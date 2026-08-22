import { v4 as uuid } from "uuid";
import type { EventStore } from "@ghost-harness/event-store";
import type { Clock } from "@ghost-harness/testkit";
import {
  BoundedCommandRequestSchema,
  hashPayload,
  type AuthorizationGrant,
  type BoundedCommandRequest,
  type CommandRejectionReason,
  type DispatchRecord,
  type ExperienceManifest,
  type OperationalEnvelope,
  type PolicyDecision,
  type StateTransitionRecord,
} from "@ghost-harness/contracts";
import { ResourceRegistry } from "./registry.js";
import { GrantManager } from "./grants.js";
import { EnvelopeManager } from "./envelope-manager.js";

export interface GhostCoreOptions {
  eventStore: EventStore;
  clock: Clock;
}

/**
 * Ghost Core: deny-by-default policy engine. No command reaches the
 * Host Interface without passing every check in `submitCommand`, and
 * `dispatch` refuses to run for anything that was not explicitly
 * allowed (required test #12: malformed / unversioned / unauthorized /
 * expired / out-of-range / out-of-sequence commands produce zero Host
 * dispatches).
 */
export class GhostCore {
  readonly registry = new ResourceRegistry();
  readonly grants = new GrantManager();
  readonly envelopes = new EnvelopeManager();

  private readonly lastSequence = new Map<string, number>();
  private readonly decisionCache = new Map<string, PolicyDecision>();
  private readonly strEvents: StateTransitionRecord[] = [];
  private readonly allEventIds: string[] = [];
  private hostDispatchCount = 0;

  constructor(private readonly opts: GhostCoreOptions) {}

  getHostDispatchCount(): number {
    return this.hostDispatchCount;
  }

  issueGrant(input: {
    subjectActorId: string;
    scopes: string[];
    resourceIds: string[];
    ttlMs: number;
    simulatorOnly: boolean;
  }): AuthorizationGrant {
    const now = this.opts.clock.nowMs();
    const grant: AuthorizationGrant = {
      kind: "authorization_grant",
      grantId: uuid(),
      subjectActorId: input.subjectActorId,
      scopes: input.scopes,
      resourceIds: input.resourceIds,
      issuedAtMs: now,
      expiresAtMs: now + input.ttlMs,
      simulatorOnly: input.simulatorOnly,
      nonPortable: input.simulatorOnly,
      revoked: false,
      fencingToken: this.grants.allocateFencingToken(),
    };
    this.grants.issue(grant);
    return grant;
  }

  reviseEnvelope(resourceId: string, envelope: OperationalEnvelope): void {
    this.envelopes.setEnvelope(resourceId, envelope);
  }

  /**
   * Full policy pipeline. Accepts `unknown` because a wire message may
   * be structurally invalid -- MALFORMED and UNKNOWN_VERSION must be
   * detected before any typed field access.
   */
  async submitCommand(raw: unknown, actorId: string): Promise<PolicyDecision> {
    const now = this.opts.clock.nowMs();

    if (typeof raw !== "object" || raw === null) {
      return this.deny(uuid(), "MALFORMED");
    }
    const obj = raw as Record<string, unknown>;
    if (obj["protocolVersion"] !== "1.0") {
      return this.deny(String(obj["commandId"] ?? uuid()), "UNKNOWN_VERSION");
    }
    const parsed = BoundedCommandRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return this.deny(String(obj["commandId"] ?? uuid()), "MALFORMED");
    }
    const cmd = parsed.data;

    const streamId = `commands:${cmd.sessionId}:${cmd.resourceId}`;
    const cmdHash = hashPayload(cmd);

    let deduplicated = false;
    try {
      const outcome = await this.opts.eventStore.append(
        {
          kind: "event_envelope",
          streamId,
          type: "command.received",
          correlationId: cmd.commandId,
          producerId: actorId,
          producerSeq: cmd.sequence,
          idempotencyKey: cmd.idempotencyKey,
          payload: { cmd, cmdHash },
          provenance: actorId,
          baseStateVersion: await this.opts.eventStore.getStreamVersion(streamId),
          occurredAtMs: now,
        },
        null,
      );
      this.allEventIds.push(outcome.event.eventId);
      deduplicated = outcome.deduplicated;
    } catch {
      // IdempotencyConflictError: same key, different payload.
      return this.deny(cmd.commandId, "DUPLICATE_IDEMPOTENCY_CONFLICT");
    }

    if (deduplicated) {
      const cached = this.decisionCache.get(`${streamId}:${cmd.idempotencyKey}`);
      if (!cached) {
        // First-ever observation predates process start (should not happen in-process); fail closed.
        return this.deny(cmd.commandId, "MALFORMED");
      }
      if (!cached.allow) return cached;
      // A cached ALLOW is only replayable while it is STILL authorized. Grants
      // can be revoked, resources degraded and envelopes revised between the
      // original decision and the replay, so re-evaluate before re-approving
      // (audit finding F3).
      const staleReasons = this.evaluateAuthorization(cmd, actorId, now);
      if (staleReasons.length > 0) {
        this.recordSTR(cmd.resourceId, "command.replay_revalidation", "DENIED", staleReasons.join(","));
        return {
          kind: "policy_decision",
          decisionId: uuid(),
          commandId: cmd.commandId,
          decidedAtMs: now,
          allow: false,
          reasons: staleReasons,
        };
      }
      return cached;
    }

    const reasons: CommandRejectionReason[] = [];

    const seqKey = `${cmd.sessionId}:${cmd.resourceId}`;
    const lastSeq = this.lastSequence.get(seqKey) ?? -1;
    if (cmd.sequence <= lastSeq) reasons.push("OUT_OF_SEQUENCE");

    // Everything except the sequence check is time- and state-dependent, so it
    // lives in evaluateAuthorization() and is re-run at replay and at dispatch.
    reasons.push(...this.evaluateAuthorization(cmd, actorId, now));

    const allow = reasons.length === 0;
    if (allow) {
      this.lastSequence.set(seqKey, cmd.sequence);
      this.envelopes.enqueue(cmd, actorId);
    }

    const decision: PolicyDecision = {
      kind: "policy_decision",
      decisionId: uuid(),
      commandId: cmd.commandId,
      decidedAtMs: now,
      allow,
      reasons,
    };
    this.decisionCache.set(`${streamId}:${cmd.idempotencyKey}`, decision);
    this.recordSTR(cmd.resourceId, "command.decision", allow ? "COMPLETED" : "DENIED", reasons.join(","));
    return decision;
  }

  /**
   * Dispatches a previously-allowed command to the (simulated) Host.
   * Structurally cannot dispatch anything that was denied, invalidated
   * by an envelope revision, or never submitted.
   */
  dispatch(commandId: string, hostId: string): DispatchRecord | null {
    const queued = this.envelopes.get(commandId);
    if (!queued || queued.status !== "QUEUED") return null;

    // Authorization is revalidated HERE, against current state, not inherited
    // from the decision recorded at submitCommand() time. A grant revoked or
    // expired, a resource degraded, or an envelope revised in the interval
    // between approval and dispatch must all fail closed (audit finding F2).
    const now = this.opts.clock.nowMs();
    const reasons = this.evaluateAuthorization(queued.command, queued.actorId, now);
    if (reasons.length > 0) {
      this.envelopes.markRejected(commandId);
      this.recordSTR(
        queued.command.resourceId,
        "command.dispatch_revalidation",
        "DENIED",
        reasons.join(","),
      );
      return null;
    }

    this.envelopes.markDispatched(commandId);
    this.hostDispatchCount += 1;
    return {
      kind: "dispatch_record",
      dispatchId: uuid(),
      commandId,
      dispatchedAtMs: now,
      hostId,
    };
  }

  /**
   * All state- and time-dependent authorization checks for one command.
   * Deliberately excludes the monotonic sequence check, which is a submit-time
   * concern only (by dispatch time the command's own sequence is already the
   * recorded high-water mark).
   */
  private evaluateAuthorization(
    cmd: BoundedCommandRequest,
    actorId: string,
    nowMs: number,
  ): CommandRejectionReason[] {
    const reasons: CommandRejectionReason[] = [];

    if (cmd.expiresAtMs <= nowMs) reasons.push("EXPIRED");

    const grant = this.grants.findLiveGrant(actorId, cmd.capabilityId, cmd.resourceId, nowMs);
    if (!grant) {
      reasons.push("NO_LIVE_GRANT");
    } else if (grant.fencingToken !== cmd.fencingToken) {
      reasons.push("UNAUTHORIZED");
    }

    if (!this.registry.isReady(cmd.resourceId)) reasons.push("RESOURCE_UNAVAILABLE");

    const envelope = this.envelopes.getEnvelope(cmd.resourceId);
    if (!envelope) {
      reasons.push("RESOURCE_UNAVAILABLE");
    } else if (cmd.envelopeRevision !== envelope.revision) {
      reasons.push("OUT_OF_RANGE");
    } else {
      const speed = cmd.params["speedMps"];
      const distance = cmd.params["distanceM"];
      if (typeof speed === "number" && speed > envelope.mobility.maxSpeedMps) {
        reasons.push("ENVELOPE_VIOLATION");
      }
      if (typeof distance === "number" && distance > envelope.mobility.maxDistancePerCommandM) {
        reasons.push("ENVELOPE_VIOLATION");
      }
    }

    return reasons;
  }

  private deny(commandId: string, reason: CommandRejectionReason): PolicyDecision {
    this.recordSTR("unknown", "command.decision", "DENIED", reason);
    return {
      kind: "policy_decision",
      decisionId: uuid(),
      commandId,
      decidedAtMs: this.opts.clock.nowMs(),
      allow: false,
      reasons: [reason],
    };
  }

  recordSTR(
    resourceId: string,
    actionType: string,
    result: StateTransitionRecord["result"],
    reason = "",
  ): StateTransitionRecord {
    const str: StateTransitionRecord = {
      kind: "state_transition_record",
      transitionId: uuid(),
      seq: this.strEvents.length + 1,
      correlationId: resourceId,
      preState: {},
      action: { type: actionType, params: {} },
      interstitial: [],
      postState: {},
      result,
      reason,
      next: "",
      recordedAtMs: this.opts.clock.nowMs(),
    };
    this.strEvents.push(str);
    return str;
  }

  getSTRs(): StateTransitionRecord[] {
    return [...this.strEvents];
  }

  /** Evidence-only export: never includes credentials, grants, leases, trust, or armed state. */
  experienceExport(sessionId: string): ExperienceManifest {
    const now = this.opts.clock.nowMs();
    const transitionIds = this.strEvents.map((s) => s.transitionId);
    const eventIds = [...this.allEventIds];
    const manifest: Omit<ExperienceManifest, "contentHash"> = {
      kind: "experience_manifest",
      manifestId: uuid(),
      sessionId,
      exportedAtMs: now,
      transitionIds,
      eventIds,
      excludes: {
        credentials: true,
        authorizationGrants: true,
        workLeases: true,
        controlLeases: true,
        trustTiers: true,
        armedState: true,
      },
    };
    return { ...manifest, contentHash: hashPayload(manifest) };
  }
}
