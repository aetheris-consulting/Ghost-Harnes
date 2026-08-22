import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { WorkLeaseManager } from "@ghost-harness/ai2ai-coordinator";

/**
 * Required test #4: presence alone -- with zero evidence-bearing
 * progress checkpoints -- can never keep a lease alive past its hard
 * bound. After the clock passes hardMaxExpiresAtMs, repeated in-order
 * presence signals still leave the lease dead.
 */
describe("presence without evidence cannot keep lease past hard bound", () => {
  it("lease dies at the hard bound regardless of presence traffic", () => {
    const clock = new FakeClock(0);
    const leases = new WorkLeaseManager(clock, { initialTtlMs: 1000, renewalTtlMs: 500, hardMaxLifetimeMs: 1000 });
    const lease = leases.create("attempt-1", 1);
    expect(leases.isLive(lease.leaseId)).toBe(true);

    clock.advance(1500); // past both the initial TTL and the hard bound
    expect(leases.isLive(lease.leaseId)).toBe(false);

    for (let seq = 1; seq <= 5; seq += 1) {
      leases.recordPresence({
        kind: "adapter_presence",
        attemptId: "attempt-1",
        providerAdapterId: "provider-fake-a",
        state: "ALIVE",
        sentAtMs: clock.nowMs(),
        presenceSeq: seq,
      });
    }
    expect(leases.isLive(lease.leaseId)).toBe(false);
    expect(leases.get(lease.leaseId)!.expiresAtMs).toBeLessThanOrEqual(lease.hardMaxExpiresAtMs);
  });
});
