import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";

/**
 * Required test #12: malformed, unversioned, unauthorized, expired,
 * out-of-range, and out-of-sequence commands must all be denied and
 * must never increment the Host dispatch counter. Every scenario runs
 * against a resource that IS enrolled and ready with a valid envelope,
 * so only the specific defect under test is responsible for the
 * denial.
 */
describe("deny-by-default: zero Host dispatches for any invalid command", () => {
  async function makeReadyCore(): Promise<{ core: GhostCore; clock: FakeClock; envelopeRevision: number }> {
    const clock = new FakeClock(1000);
    const core = new GhostCore({ eventStore: new InMemoryEventStore(), clock });
    core.registry.discover({
      kind: "resource_descriptor",
      resourceId: "rover-1",
      hostId: "host-agent-1",
      resourceClass: "sim.rover",
      state: "DISCOVERED",
      staleness: "FRESH",
      ageMs: 0,
      capabilityIds: ["rover-1.move.translate"],
      trustTier: "EXPERIMENTAL",
    });
    core.registry.addCapability({
      kind: "capability_descriptor",
      capabilityId: "rover-1.move.translate",
      family: "move",
      resourceId: "rover-1",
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
        claimedCapabilities: ["rover-1.move.translate"],
        verifiedCapabilities: ["rover-1.move.translate"],
        trustTier: "EXPERIMENTAL",
        envelopeCeiling: {},
      },
      "rover-1",
    );
    core.reviseEnvelope("rover-1", {
      kind: "operational_envelope",
      envelopeId: "env-1",
      revision: 1,
      issuedAtMs: clock.nowMs(),
      mobility: { maxSpeedMps: 2, maxDistancePerCommandM: 5, geofence: "sim-arena-1" },
      requirements: { watchdogActive: true, physicalEstopReachable: true, operatorPresent: true, batteryMinPercent: 20 },
    });
    return { core, clock, envelopeRevision: 1 };
  }

  function baseCommand(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "bounded_command_request",
      commandId: `cmd-${Math.random()}`,
      idempotencyKey: `idem-${Math.random()}`,
      protocolVersion: "1.0",
      sessionId: "sess-1",
      grantId: "no-grant",
      fencingToken: 0,
      capabilityId: "rover-1.move.translate",
      resourceId: "rover-1",
      envelopeRevision: 1,
      sequence: 0,
      issuedAtMs: 1000,
      expiresAtMs: 6000,
      params: { distanceM: 1 },
      ...overrides,
    };
  }

  it("MALFORMED: structurally invalid command", async () => {
    const { core } = await makeReadyCore();
    const decision = await core.submitCommand({ protocolVersion: "1.0", commandId: "x" }, "operator-1");
    expect(decision.allow).toBe(false);
    expect(decision.reasons).toContain("MALFORMED");
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("UNKNOWN_VERSION: wrong protocol version", async () => {
    const { core } = await makeReadyCore();
    const decision = await core.submitCommand(baseCommand({ protocolVersion: "2.0" }), "operator-1");
    expect(decision.allow).toBe(false);
    expect(decision.reasons).toContain("UNKNOWN_VERSION");
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("UNAUTHORIZED: live grant exists but fencing token mismatches", async () => {
    const { core, clock } = await makeReadyCore();
    const grant = core.issueGrant({
      subjectActorId: "operator-1",
      scopes: ["rover-1.move.translate"],
      resourceIds: ["rover-1"],
      ttlMs: 10_000,
      simulatorOnly: true,
    });
    const decision = await core.submitCommand(
      baseCommand({ grantId: grant.grantId, fencingToken: grant.fencingToken + 999, issuedAtMs: clock.nowMs(), expiresAtMs: clock.nowMs() + 5000 }),
      "operator-1",
    );
    expect(decision.allow).toBe(false);
    expect(decision.reasons).toContain("UNAUTHORIZED");
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("EXPIRED: command's own expiry already passed", async () => {
    const { core, clock } = await makeReadyCore();
    // issuedAtMs/expiresAtMs must both be nonnegative and expiresAtMs > issuedAtMs
    // (schema refine), while expiresAtMs is still <= now so the EXPIRED check trips.
    const decision = await core.submitCommand(
      baseCommand({ issuedAtMs: 100, expiresAtMs: 500 }),
      "operator-1",
    );
    expect(decision.allow).toBe(false);
    expect(decision.reasons).toContain("EXPIRED");
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("OUT_OF_RANGE: envelope revision mismatch", async () => {
    const { core, clock } = await makeReadyCore();
    const decision = await core.submitCommand(
      baseCommand({ envelopeRevision: 999, issuedAtMs: clock.nowMs(), expiresAtMs: clock.nowMs() + 5000 }),
      "operator-1",
    );
    expect(decision.allow).toBe(false);
    expect(decision.reasons).toContain("OUT_OF_RANGE");
    expect(core.getHostDispatchCount()).toBe(0);
  });

  it("OUT_OF_SEQUENCE: sequence not strictly increasing", async () => {
    const { core, clock } = await makeReadyCore();
    const grant = core.issueGrant({
      subjectActorId: "operator-1",
      scopes: ["rover-1.move.translate"],
      resourceIds: ["rover-1"],
      ttlMs: 10_000,
      simulatorOnly: true,
    });
    const first = baseCommand({
      grantId: grant.grantId,
      fencingToken: grant.fencingToken,
      sequence: 2,
      issuedAtMs: clock.nowMs(),
      expiresAtMs: clock.nowMs() + 5000,
    });
    await core.submitCommand(first, "operator-1");
    core.dispatch(first["commandId"] as string, "host-agent-1");
    expect(core.getHostDispatchCount()).toBe(1);

    const outOfSeq = baseCommand({
      grantId: grant.grantId,
      fencingToken: grant.fencingToken,
      sequence: 1, // not strictly greater than the previous sequence=2
      issuedAtMs: clock.nowMs(),
      expiresAtMs: clock.nowMs() + 5000,
    });
    const decision = await core.submitCommand(outOfSeq, "operator-1");
    expect(decision.allow).toBe(false);
    expect(decision.reasons).toContain("OUT_OF_SEQUENCE");
    expect(core.getHostDispatchCount()).toBe(1); // unchanged by the rejected command
  });
});
