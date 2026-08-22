import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";
import { Ai2AiCoordinator } from "@ghost-harness/ai2ai-coordinator";

/**
 * Required test #10: handing a charter off from one provider adapter
 * to another preserves artifact provenance (which adapter produced
 * which artifact) but transfers zero resource authority -- the new
 * provider's actor still has no live grant of its own.
 */
describe("provider switch preserves provenance, not authority", () => {
  it("handoff carries provenance forward and grants nothing", () => {
    const clock = new FakeClock(0);
    const eventStore = new InMemoryEventStore();
    const coordinator = new Ai2AiCoordinator({
      clock,
      eventStore,
      leaseConfig: { initialTtlMs: 10_000, renewalTtlMs: 5_000, hardMaxLifetimeMs: 30_000 },
    });
    const core = new GhostCore({ eventStore, clock });

    const charter = coordinator.createCharter("multi-provider objective", "task-1");
    const { attempt: attemptA } = coordinator.startAttempt(charter.charterId, "provider-fake-a");
    const artifact = coordinator.submitArtifact(attemptA.attemptId, "partial work", "account-a-1");
    expect(artifact.provenance.providerAdapterId).toBe("provider-fake-a");

    const handoff = coordinator.handoff(charter.charterId, "provider-fake-a", "provider-fake-b", attemptA.attemptId);
    expect(handoff.transfersAuthority).toBe(false);
    expect(handoff.preservedProvenanceOf).toContain(artifact.artifactId);
    expect(coordinator.leases.isLive(attemptA.leaseId)).toBe(false); // released on handoff

    const { attempt: attemptB } = coordinator.startAttempt(charter.charterId, "provider-fake-b");
    const artifact2 = coordinator.submitArtifact(attemptB.attemptId, "continued work", "account-b-1");
    expect(artifact2.provenance.providerAdapterId).toBe("provider-fake-b");
    // Provenance differs per-artifact; neither provider ever held resource authority.
    expect(core.grants.findLiveGrant("provider-fake-a", "rover-1.move.translate", "rover-1", clock.nowMs())).toBeUndefined();
    expect(core.grants.findLiveGrant("provider-fake-b", "rover-1.move.translate", "rover-1", clock.nowMs())).toBeUndefined();
  });
});
