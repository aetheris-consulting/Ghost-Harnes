import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";
import { Ai2AiCoordinator } from "@ghost-harness/ai2ai-coordinator";

/**
 * Required test #8: a process restart never resurrects standing
 * authority (grants), AI work leases, or armed state. Grants and
 * leases live only in runtime memory (ADR-0004); replaying the event
 * log after a simulated restart must show zero live grants and zero
 * live leases even though the *fact* they once existed is still in
 * the append-only log.
 */
describe("restart does not resurrect grants, leases, or armed state", () => {
  it("a fresh GhostCore + coordinator over the same event log has zero live grants/leases", async () => {
    const clock = new FakeClock(0);
    const eventStore = new InMemoryEventStore();

    const core = new GhostCore({ eventStore, clock });
    const grant = core.issueGrant({
      subjectActorId: "operator-1",
      scopes: ["rover-1.move.translate"],
      resourceIds: ["rover-1"],
      ttlMs: 10_000,
      simulatorOnly: true,
    });
    expect(core.grants.liveCount(clock.nowMs())).toBe(1);

    const coordinator = new Ai2AiCoordinator({
      clock,
      eventStore,
      leaseConfig: { initialTtlMs: 10_000, renewalTtlMs: 5_000, hardMaxLifetimeMs: 30_000 },
    });
    const charter = coordinator.createCharter("pre-restart work", "task-1");
    const { attempt } = coordinator.startAttempt(charter.charterId, "provider-fake-a");
    expect(coordinator.leases.isLive(attempt.leaseId)).toBe(true);

    // Simulate a process restart: brand-new, empty runtime objects reading the SAME event log.
    const restartedCore = new GhostCore({ eventStore, clock });
    expect(restartedCore.grants.liveCount(clock.nowMs())).toBe(0);

    const { stateHash: hashBeforeRestart } = await coordinator.restartAndReplay();
    expect(coordinator.leases.isLive(attempt.leaseId)).toBe(false);

    const restartedCoordinator = new Ai2AiCoordinator({
      clock,
      eventStore,
      leaseConfig: { initialTtlMs: 10_000, renewalTtlMs: 5_000, hardMaxLifetimeMs: 30_000 },
    });
    const { stateHash: hashAfterFreshInstance } = await restartedCoordinator.restartAndReplay();
    expect(hashAfterFreshInstance).toBe(hashBeforeRestart); // same log, same audit hash
    expect(restartedCoordinator.leases.get(attempt.leaseId)).toBeUndefined();

    // The fact a grant was issued is still auditable evidence; the grant is simply not live.
    expect(grant.grantId).toBeTruthy();
  });
});
