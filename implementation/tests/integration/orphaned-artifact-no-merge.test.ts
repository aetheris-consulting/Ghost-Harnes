import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { Ai2AiCoordinator } from "@ghost-harness/ai2ai-coordinator";

/**
 * Required test #5: a worker whose lease has already expired produces
 * an orphaned artifact on late submission. Even if a reviewer later
 * ACCEPTs it, an orphaned artifact can never be adopted (isMergeable
 * stays false), and it can never merge under the old fencing token.
 */
describe("expired worker's late artifact cannot merge", () => {
  it("artifact submitted after lease expiry is orphaned and never mergeable", () => {
    const clock = new FakeClock(0);
    const coordinator = new Ai2AiCoordinator({
      clock,
      eventStore: new InMemoryEventStore(),
      leaseConfig: { initialTtlMs: 100, renewalTtlMs: 50, hardMaxLifetimeMs: 200 },
    });

    const charter = coordinator.createCharter("late work", "task-1");
    const { attempt, fencingToken } = coordinator.startAttempt(charter.charterId, "provider-fake-a");

    clock.advance(1000); // well past initialTtlMs and hardMaxLifetimeMs

    const artifact = coordinator.submitArtifact(attempt.attemptId, "late content");
    expect(artifact.orphaned).toBe(true);
    expect(artifact.fencingTokenAtProduction).toBe(fencingToken);

    const review = coordinator.review(artifact.artifactId, "provider-fake-b", "ACCEPT", "looks fine on paper");
    expect(review.outcome).toBe("ACCEPT");
    expect(coordinator.isMergeable(artifact.artifactId)).toBe(false);
  });
});
