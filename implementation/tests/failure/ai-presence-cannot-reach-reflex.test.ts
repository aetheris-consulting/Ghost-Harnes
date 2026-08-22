import { describe, expect, it } from "vitest";
import { decodeHostReflex, encode } from "@ghost-harness/host-protocol";

/**
 * Required test #17: AI2AI presence/progress traffic must be
 * structurally unable to reach the Host<->reflex endpoint. There is no
 * overlap between the AdapterPresence/ProgressCheckpoint contracts and
 * the HostReflexHeartbeat contract the reflex wire schema accepts, so
 * any attempt to frame AI2AI traffic as a reflex heartbeat is rejected
 * at the schema boundary before it could ever reach ReflexWatchdog
 * (which additionally only exposes `acceptHeartbeat(HostReflexHeartbeat)`
 * -- there is no method on it that takes an AdapterPresence at all).
 */
describe("AI presence traffic cannot reach the Host/reflex endpoint", () => {
  it("framing an AdapterPresence object as a reflex heartbeat is rejected as malformed", () => {
    const aiPresenceMasqueradingAsHeartbeat = {
      type: "reflex_heartbeat",
      payload: {
        kind: "adapter_presence",
        attemptId: "attempt-1",
        providerAdapterId: "provider-fake-a",
        state: "ALIVE",
        sentAtMs: 0,
        presenceSeq: 1,
      },
    };
    const raw = encode(aiPresenceMasqueradingAsHeartbeat as unknown as never);
    const decoded = decodeHostReflex(raw);
    expect(decoded.ok).toBe(false);
    expect(decoded.malformed).toBe(true);
    expect(decoded.message).toBeUndefined();
  });

  it("a well-formed heartbeat still requires the exact HostReflexHeartbeat shape", () => {
    const valid = encode({
      type: "reflex_heartbeat",
      payload: { kind: "host_reflex_heartbeat", hostId: "host-agent-1", leaseId: "lease-1", sequence: 1, sentAtMs: 0 },
    });
    const decoded = decodeHostReflex(valid);
    expect(decoded.ok).toBe(true);
    expect(decoded.message?.payload.hostId).toBe("host-agent-1");
  });
});
