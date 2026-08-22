import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { Ai2AiCoordinator } from "@ghost-harness/ai2ai-coordinator";

/**
 * Required test #9: an independent reviewer's REJECT outcome must
 * never allow the artifact to be adopted into canonical state.
 */
describe("reviewer rejection prevents adoption", () => {
  it("a REJECTed artifact is never mergeable", () => {
    const clock = new FakeClock(0);
    const coordinator = new Ai2AiCoordinator({
      clock,
      eventStore: new InMemoryEventStore(),
      leaseConfig: { initialTtlMs: 10_000, renewalTtlMs: 5_000, hardMaxLifetimeMs: 30_000 },
    });
    const charter = coordinator.createCharter("build something", "task-1");
    const { attempt } = coordinator.startAttempt(charter.charterId, "provider-fake-a");
    const artifact = coordinator.submitArtifact(attempt.attemptId, "content");
    expect(artifact.orphaned).toBe(false);

    const review = coordinator.review(artifact.artifactId, "provider-fake-b", "REJECT", "does not satisfy objective");
    expect(review.outcome).toBe("REJECT");
    expect(coordinator.isMergeable(artifact.artifactId)).toBe(false);
  });

  it("a reviewer can never review its own artifact (independent review invariant)", () => {
    const clock = new FakeClock(0);
    const coordinator = new Ai2AiCoordinator({
      clock,
      eventStore: new InMemoryEventStore(),
      leaseConfig: { initialTtlMs: 10_000, renewalTtlMs: 5_000, hardMaxLifetimeMs: 30_000 },
    });
    const charter = coordinator.createCharter("build something", "task-1");
    const { attempt } = coordinator.startAttempt(charter.charterId, "provider-fake-a");
    const artifact = coordinator.submitArtifact(attempt.attemptId, "content");
    expect(() => coordinator.review(artifact.artifactId, "provider-fake-a", "ACCEPT")).toThrow();
  });
});
