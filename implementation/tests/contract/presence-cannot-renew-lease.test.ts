import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { WorkLeaseManager } from "@ghost-harness/ai2ai-coordinator";

/**
 * Required test #3: a reordered (out-of-sequence) presence signal must
 * not extend a work lease's expiry, asserted on the lease's own
 * expiresAtMs field.
 */
describe("presence cannot renew lease", () => {
  it("a reordered presence signal leaves lease expiry unchanged", () => {
    const clock = new FakeClock(0);
    const leases = new WorkLeaseManager(clock, { initialTtlMs: 1000, renewalTtlMs: 500, hardMaxLifetimeMs: 5000 });
    const lease = leases.create("attempt-1", 1);
    const expiryBefore = leases.get(lease.leaseId)!.expiresAtMs;

    leases.recordPresence({
      kind: "adapter_presence",
      attemptId: "attempt-1",
      providerAdapterId: "provider-fake-a",
      state: "ALIVE",
      sentAtMs: clock.nowMs(),
      presenceSeq: 5,
    });
    // A later presence with a LOWER sequence number (reordered/duplicate) arrives second.
    const secondResult = leases.recordPresence({
      kind: "adapter_presence",
      attemptId: "attempt-1",
      providerAdapterId: "provider-fake-a",
      state: "ALIVE",
      sentAtMs: clock.nowMs(),
      presenceSeq: 3,
    });

    expect(secondResult.accepted).toBe(false);
    expect(leases.get(lease.leaseId)!.expiresAtMs).toBe(expiryBefore);
  });
});
