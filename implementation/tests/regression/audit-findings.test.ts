import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";
import { envelopeIsTighterOrEqual } from "@ghost-harness/contracts";
import type { BoundedCommandRequest, OperationalEnvelope } from "@ghost-harness/contracts";

/**
 * Regression tests for the findings raised in the Phase 1 security audit.
 *
 * Each test here began life as an adversarial probe that PASSED against v1 by
 * asserting the broken behaviour. They are inverted here: they now assert the
 * behaviour the architecture documents already claim, and they fail if the
 * corresponding fix is ever reverted.
 *
 *   F2 -- authorization is revalidated at dispatch, not inherited from submit.
 *   F3 -- a cached ALLOW is not replayable once it is no longer authorized.
 *   F4 -- "tighter or equal" covers the geofence and every safety requirement.
 */

const RESOURCE = "rover-1";
const CAPABILITY = "rover-1.move.translate";
const ACTOR = "operator-1";

function envelope(
  revision: number,
  mobility: Partial<OperationalEnvelope["mobility"]> = {},
  requirements: Partial<OperationalEnvelope["requirements"]> = {},
): OperationalEnvelope {
  return {
    kind: "operational_envelope",
    envelopeId: "env-1",
    revision,
    issuedAtMs: 0,
    mobility: { maxSpeedMps: 2, maxDistancePerCommandM: 5, geofence: "sim-arena-1", ...mobility },
    requirements: {
      watchdogActive: true,
      physicalEstopReachable: true,
      operatorPresent: true,
      batteryMinPercent: 20,
      ...requirements,
    },
  };
}

/** A Ghost Core with rover-1 discovered, enrolled, ready, and under envelope revision 1. */
function readyCore(): { core: GhostCore; clock: FakeClock } {
  const clock = new FakeClock(1000);
  const core = new GhostCore({ eventStore: new InMemoryEventStore(), clock });
  core.registry.discover({
    kind: "resource_descriptor",
    resourceId: RESOURCE,
    hostId: "host-agent-1",
    resourceClass: "sim.rover",
    state: "DISCOVERED",
    staleness: "FRESH",
    ageMs: 0,
    capabilityIds: [CAPABILITY],
    trustTier: "EXPERIMENTAL",
  });
  core.registry.addCapability({
    kind: "capability_descriptor",
    capabilityId: CAPABILITY,
    family: "move",
    resourceId: RESOURCE,
    hostId: "host-agent-1",
    authorized: false,
    continuous: false,
    limits: {},
  });
  core.registry.enroll(
    {
      kind: "enrollment_record",
      deviceUid: "rover-1-uid",
      enrolledAtMs: clock.nowMs(),
      transportAtEnrollment: "loopback-ws-sim",
      claimedCapabilities: [CAPABILITY],
      verifiedCapabilities: [CAPABILITY],
      trustTier: "EXPERIMENTAL",
      envelopeCeiling: {},
    },
    RESOURCE,
  );
  core.reviseEnvelope(RESOURCE, envelope(1));
  return { core, clock };
}

let commandSeq = 0;
function command(overrides: Partial<BoundedCommandRequest> = {}): BoundedCommandRequest {
  commandSeq += 1;
  return {
    kind: "bounded_command_request",
    commandId: `cmd-${commandSeq}`,
    idempotencyKey: `idem-${commandSeq}`,
    protocolVersion: "1.0",
    sessionId: "sess-1",
    grantId: "grant",
    fencingToken: 0,
    capabilityId: CAPABILITY,
    resourceId: RESOURCE,
    envelopeRevision: 1,
    sequence: commandSeq,
    issuedAtMs: 1000,
    expiresAtMs: 60_000,
    params: { distanceM: 1 },
    ...overrides,
  };
}

function grantFor(core: GhostCore, ttlMs = 30_000) {
  return core.issueGrant({
    subjectActorId: ACTOR,
    scopes: [CAPABILITY],
    resourceIds: [RESOURCE],
    ttlMs,
    simulatorOnly: true,
  });
}

describe("F2 -- authorization is revalidated at dispatch", () => {
  it("a grant revoked between submit and dispatch blocks the dispatch", async () => {
    const { core, clock } = readyCore();
    const grant = grantFor(core);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });

    expect((await core.submitCommand(cmd, ACTOR)).allow).toBe(true);

    core.grants.revoke(grant.grantId, clock.nowMs());

    expect(core.dispatch(cmd.commandId, "host-agent-1")).toBeNull();
    expect(core.getHostDispatchCount()).toBe(0);
    // the queued command is burned, not left dispatchable on a later retry
    expect(core.envelopes.get(cmd.commandId)?.status).toBe("REJECTED");
  });

  it("a resource revoked between submit and dispatch blocks the dispatch", async () => {
    const { core } = readyCore();
    const grant = grantFor(core);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });

    expect((await core.submitCommand(cmd, ACTOR)).allow).toBe(true);

    core.registry.revoke(RESOURCE);

    expect(core.dispatch(cmd.commandId, "host-agent-1")).toBeNull();
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("a grant that expires between submit and dispatch blocks the dispatch", async () => {
    const { core, clock } = readyCore();
    const grant = grantFor(core, 5_000);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });

    expect((await core.submitCommand(cmd, ACTOR)).allow).toBe(true);

    clock.advance(10_000); // past the grant's TTL

    expect(core.dispatch(cmd.commandId, "host-agent-1")).toBeNull();
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("a command whose own expiry passes between submit and dispatch blocks the dispatch", async () => {
    const { core, clock } = readyCore();
    const grant = grantFor(core);
    const cmd = command({
      grantId: grant.grantId,
      fencingToken: grant.fencingToken,
      expiresAtMs: 5_000,
    });

    expect((await core.submitCommand(cmd, ACTOR)).allow).toBe(true);

    clock.advance(10_000);

    expect(core.dispatch(cmd.commandId, "host-agent-1")).toBeNull();
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("still dispatches normally when authorization is intact at dispatch time", async () => {
    const { core } = readyCore();
    const grant = grantFor(core);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });

    expect((await core.submitCommand(cmd, ACTOR)).allow).toBe(true);

    const record = core.dispatch(cmd.commandId, "host-agent-1");
    expect(record).not.toBeNull();
    expect(record?.commandId).toBe(cmd.commandId);
    expect(core.getHostDispatchCount()).toBe(1);
  });

  it("a dispatch is not repeatable", async () => {
    const { core } = readyCore();
    const grant = grantFor(core);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });
    await core.submitCommand(cmd, ACTOR);

    expect(core.dispatch(cmd.commandId, "host-agent-1")).not.toBeNull();
    expect(core.dispatch(cmd.commandId, "host-agent-1")).toBeNull();
    expect(core.getHostDispatchCount()).toBe(1);
  });
});

describe("F3 -- a cached ALLOW is not replayable once it is no longer authorized", () => {
  it("replaying an identical command after revocation is denied", async () => {
    const { core, clock } = readyCore();
    const grant = grantFor(core);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });

    expect((await core.submitCommand(cmd, ACTOR)).allow).toBe(true);

    core.grants.revoke(grant.grantId, clock.nowMs());

    const replay = await core.submitCommand(cmd, ACTOR);
    expect(replay.allow).toBe(false);
    expect(replay.reasons).toContain("NO_LIVE_GRANT");
  });

  it("replaying while still authorized preserves idempotency and returns the same verdict", async () => {
    const { core } = readyCore();
    const grant = grantFor(core);
    const cmd = command({ grantId: grant.grantId, fencingToken: grant.fencingToken });

    const first = await core.submitCommand(cmd, ACTOR);
    const second = await core.submitCommand(cmd, ACTOR);

    expect(first.allow).toBe(true);
    expect(second.allow).toBe(true);
    expect(second.decisionId).toBe(first.decisionId); // same decision, not a new approval
    expect(core.getHostDispatchCount()).toBe(0); // replay alone never dispatches
  });

  it("a cached DENY stays denied", async () => {
    const { core } = readyCore();
    const cmd = command({ grantId: "no-grant", fencingToken: 0 });

    const first = await core.submitCommand(cmd, ACTOR);
    const second = await core.submitCommand(cmd, ACTOR);

    expect(first.allow).toBe(false);
    expect(second.allow).toBe(false);
  });
});

describe("F4 -- envelopeIsTighterOrEqual covers geofence and safety requirements", () => {
  it("an identical envelope is tighter-or-equal", () => {
    expect(envelopeIsTighterOrEqual(envelope(2), envelope(1))).toBe(true);
  });

  it("a genuinely narrower envelope is tighter", () => {
    const next = envelope(2, { maxSpeedMps: 1, maxDistancePerCommandM: 2 }, { batteryMinPercent: 40 });
    expect(envelopeIsTighterOrEqual(next, envelope(1))).toBe(true);
  });

  it("widened mobility bounds are not tighter", () => {
    expect(envelopeIsTighterOrEqual(envelope(2, { maxSpeedMps: 99 }), envelope(1))).toBe(false);
    expect(
      envelopeIsTighterOrEqual(envelope(2, { maxDistancePerCommandM: 99 }), envelope(1)),
    ).toBe(false);
  });

  it("a changed geofence is not tighter, even alongside narrower mobility bounds", () => {
    const next = envelope(2, {
      maxSpeedMps: 1,
      maxDistancePerCommandM: 1,
      geofence: "THE-WHOLE-WORLD",
    });
    expect(envelopeIsTighterOrEqual(next, envelope(1))).toBe(false);
  });

  it("disabling any safety requirement is not tighter", () => {
    const base = envelope(1);
    expect(envelopeIsTighterOrEqual(envelope(2, {}, { watchdogActive: false }), base)).toBe(false);
    expect(
      envelopeIsTighterOrEqual(envelope(2, {}, { physicalEstopReachable: false }), base),
    ).toBe(false);
    expect(envelopeIsTighterOrEqual(envelope(2, {}, { operatorPresent: false }), base)).toBe(false);
    expect(envelopeIsTighterOrEqual(envelope(2, {}, { batteryMinPercent: 0 }), base)).toBe(false);
  });

  it("the exact v1 bypass -- narrow speed, widen geofence, disable every guard -- is rejected", () => {
    const next = envelope(
      2,
      { maxSpeedMps: 1, maxDistancePerCommandM: 1, geofence: "THE-WHOLE-WORLD" },
      {
        watchdogActive: false,
        physicalEstopReachable: false,
        operatorPresent: false,
        batteryMinPercent: 0,
      },
    );
    expect(envelopeIsTighterOrEqual(next, envelope(1))).toBe(false);
  });

  it("re-enabling a requirement that was already off is tighter", () => {
    const prev = envelope(1, {}, { watchdogActive: false });
    const next = envelope(2, {}, { watchdogActive: true });
    expect(envelopeIsTighterOrEqual(next, prev)).toBe(true);
  });
});
