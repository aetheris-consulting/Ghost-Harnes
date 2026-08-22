import { v4 as uuid } from "uuid";
import type { Clock } from "@ghost-harness/testkit";
import type { EventStore } from "@ghost-harness/event-store";
import {
  hashPayload,
  type AdapterPresence,
  type Artifact,
  type Attempt,
  type CollaborationCharter,
  type Handoff,
  type ProgressCheckpoint,
  type Review,
  type ReviewOutcome,
} from "@ghost-harness/contracts";
import { WorkLeaseManager, type WorkLeaseConfig } from "./work-lease-manager.js";
import { ReviewWorkflow } from "./review-workflow.js";
import { ContentAddressedArtifactStore } from "./artifact-store.js";
import { CanonicalStateStore } from "./canonical-state.js";

export interface CoordinatorOptions {
  clock: Clock;
  eventStore: EventStore;
  leaseConfig: WorkLeaseConfig;
}

/**
 * The Ghost extension layer sitting beside the official A2A task
 * lifecycle (see apps/ghostd for the A2A server wiring). This class
 * owns everything the coding brief calls out as Ghost-specific:
 * charters/attempts/work-leases/fencing/adapter-presence-vs-progress/
 * content-addressed artifacts/independent review/handoff. None of it
 * invents A2A TaskState values -- callers attach these object ids to
 * A2A task/artifact `metadata`.
 */
export class Ai2AiCoordinator {
  readonly leases: WorkLeaseManager;
  readonly reviews: ReviewWorkflow;
  readonly artifacts = new ContentAddressedArtifactStore();
  readonly canonicalState = new CanonicalStateStore();

  private readonly charters = new Map<string, CollaborationCharter>();
  private readonly attempts = new Map<string, Attempt>();
  private readonly artifactRecords = new Map<string, Artifact>();
  private nextFencingToken = 1;

  constructor(private readonly opts: CoordinatorOptions) {
    this.leases = new WorkLeaseManager(opts.clock, opts.leaseConfig);
    this.reviews = new ReviewWorkflow(opts.clock);
  }

  createCharter(objective: string, taskId: string, maxAttempts = 3): CollaborationCharter {
    const charter: CollaborationCharter = {
      kind: "collaboration_charter",
      charterId: uuid(),
      taskId,
      objective,
      requiredReview: true,
      createdAtMs: this.opts.clock.nowMs(),
      maxAttempts,
    };
    this.charters.set(charter.charterId, charter);
    return charter;
  }

  startAttempt(charterId: string, providerAdapterId: string): { attempt: Attempt; fencingToken: number } {
    const charter = this.mustGet(this.charters, charterId, "charter");
    const attemptNumber = [...this.attempts.values()].filter((a) => a.charterId === charterId).length + 1;
    if (attemptNumber > charter.maxAttempts) {
      throw new Error(`charter ${charterId} exhausted maxAttempts=${charter.maxAttempts}`);
    }
    const fencingToken = this.nextFencingToken++;
    const attemptId = uuid();
    const lease = this.leases.create(attemptId, fencingToken);
    const attempt: Attempt = {
      kind: "attempt",
      attemptId,
      charterId,
      attemptNumber,
      providerAdapterId,
      status: "OPEN",
      leaseId: lease.leaseId,
      createdAtMs: this.opts.clock.nowMs(),
    };
    this.attempts.set(attemptId, attempt);
    return { attempt, fencingToken };
  }

  recordPresence(presence: AdapterPresence): { accepted: boolean } {
    return this.leases.recordPresence(presence);
  }

  recordProgress(checkpoint: ProgressCheckpoint): { renewed: boolean } {
    const { renewed } = this.leases.recordProgress(checkpoint);
    return { renewed };
  }

  /**
   * Submits an artifact under the attempt's *current* fencing token. If
   * the attempt's lease has since expired (or been reassigned, which
   * bumps the fencing token), the artifact is stored for audit but
   * marked orphaned and can never merge into canonical state under the
   * old token (required test #5).
   */
  submitArtifact(attemptId: string, content: string, accountId?: string): Artifact {
    const attempt = this.mustGet(this.attempts, attemptId, "attempt");
    const lease = this.leases.get(attempt.leaseId);
    const fencingTokenAtProduction = lease?.fencingToken ?? -1;
    const contentAddress = this.artifacts.put(content);
    const orphaned = !lease || !this.leases.isLive(attempt.leaseId);

    const artifact: Artifact = {
      kind: "artifact",
      artifactId: uuid(),
      attemptId,
      contentAddress,
      producedAtMs: this.opts.clock.nowMs(),
      fencingTokenAtProduction,
      orphaned,
      provenance: { providerAdapterId: attempt.providerAdapterId, accountId },
      grantsResourceAuthority: false,
    };
    this.artifactRecords.set(artifact.artifactId, artifact);
    this.attempts.set(attemptId, {
      ...attempt,
      status: orphaned ? "ORPHANED" : "SUBMITTED",
    });
    return artifact;
  }

  getArtifact(artifactId: string): Artifact | undefined {
    return this.artifactRecords.get(artifactId);
  }

  review(artifactId: string, reviewerAdapterId: string, outcome: ReviewOutcome, notes = ""): Review {
    const artifact = this.mustGet(this.artifactRecords, artifactId, "artifact");
    const review = this.reviews.submitReview(artifact, reviewerAdapterId, outcome, notes);
    const attempt = this.attempts.get(artifact.attemptId);
    if (attempt) {
      const nextStatus =
        outcome === "ACCEPT" ? "ACCEPTED" : outcome === "REWORK" ? "REWORK" : outcome === "REJECT" ? "REJECTED" : attempt.status;
      this.attempts.set(attempt.attemptId, { ...attempt, status: nextStatus });
    }
    return review;
  }

  /**
   * True only when the artifact was ACCEPTed, is not orphaned, AND its
   * fencing token still matches the attempt's live lease. Even then,
   * "mergeable" only means adoptable into the coordinator's own
   * canonical-state store -- it never implies resource authority.
   */
  isMergeable(artifactId: string): boolean {
    const artifact = this.artifactRecords.get(artifactId);
    if (!artifact || artifact.orphaned) return false;
    return this.reviews.isAdoptable(artifactId);
  }

  handoff(charterId: string, fromProviderAdapterId: string, toProviderAdapterId: string, attemptId: string): Handoff {
    const attempt = this.mustGet(this.attempts, attemptId, "attempt");
    this.leases.release(attempt.leaseId);
    const handoff: Handoff = {
      kind: "handoff",
      handoffId: uuid(),
      charterId,
      fromProviderAdapterId,
      toProviderAdapterId,
      leaseReleasedAtMs: this.opts.clock.nowMs(),
      preservedProvenanceOf: [...this.artifactRecords.values()]
        .filter((a) => a.attemptId === attemptId)
        .map((a) => a.artifactId),
      transfersAuthority: false,
    };
    return handoff;
  }

  /** Simulates coordinator process restart: replays event log for audit, wipes all live leases. */
  async restartAndReplay(): Promise<{ eventCount: number; stateHash: string }> {
    const events = await this.opts.eventStore.readAll();
    this.leases.wipeAllOnRestart();
    return { eventCount: events.length, stateHash: hashPayload(events.map((e) => e.eventId)) };
  }

  private mustGet<K, V>(map: Map<K, V>, key: K, label: string): V {
    const v = map.get(key);
    if (!v) throw new Error(`unknown ${label}: ${String(key)}`);
    return v;
  }
}
