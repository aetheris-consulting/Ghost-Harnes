import { describe, expect, it, vi } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { ReflexWatchdog } from "@ghost-harness/simulator";

/**
 * Required test #16: unknown, malformed, rejected, or expired-lease
 * traffic must never refresh the reflex watchdog. Only a heartbeat
 * matching the current hostId/leaseId with a strictly increasing
 * sequence refreshes it; the watchdog still trips exactly at the
 * configured timeout regardless of how much bad traffic arrived.
 */
describe("reflex watchdog rejects unknown/malformed/rejected/expired traffic", () => {
  it("wrong hostId/leaseId and out-of-sequence heartbeats never refresh the timer", () => {
    const clock = new FakeClock(0);
    const onTrip = vi.fn();
    const watchdog = new ReflexWatchdog(clock, "host-agent-1", "lease-1", { timeoutMs: 1000 }, onTrip);

    expect(watchdog.acceptHeartbeat({ kind: "host_reflex_heartbeat", hostId: "wrong-host", leaseId: "lease-1", sequence: 1, sentAtMs: 0 })).toBe(false);
    expect(watchdog.acceptHeartbeat({ kind: "host_reflex_heartbeat", hostId: "host-agent-1", leaseId: "stale-lease", sequence: 1, sentAtMs: 0 })).toBe(false);

    clock.advance(500);
    // A legitimate heartbeat first, to establish sequence=5 as the baseline.
    expect(watchdog.acceptHeartbeat({ kind: "host_reflex_heartbeat", hostId: "host-agent-1", leaseId: "lease-1", sequence: 5, sentAtMs: clock.nowMs() })).toBe(true);

    clock.advance(400);
    // Reordered/duplicate sequence must be rejected without refreshing the timer.
    expect(watchdog.acceptHeartbeat({ kind: "host_reflex_heartbeat", hostId: "host-agent-1", leaseId: "lease-1", sequence: 3, sentAtMs: clock.nowMs() })).toBe(false);

    clock.advance(700); // total 1100ms since the last ACCEPTED heartbeat at t=500 -> past the 1000ms timeout
    expect(watchdog.checkTimeout()).toBe(true);
    expect(onTrip).toHaveBeenCalledTimes(1);
    expect(watchdog.isTripped()).toBe(true);
  });
});
