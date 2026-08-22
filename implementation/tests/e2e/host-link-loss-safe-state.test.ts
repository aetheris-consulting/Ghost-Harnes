import { describe, expect, it } from "vitest";
import { SimRover } from "@ghost-harness/sim-rover";

/**
 * Required test #15: on a Host-link loss, a simulated device forced
 * into motion returns to its declared safe state -- asserted directly
 * on the device's safe-state value, not a log string.
 */
describe("Host-link loss forces the declared safe state", () => {
  it("a rover mid-motion returns to SAFE when the Host link is lost", () => {
    const rover = new SimRover("rover-1", "host-agent-1");
    rover.execute(
      {
        kind: "bounded_command_request",
        commandId: "cmd-1",
        idempotencyKey: "idem-1",
        protocolVersion: "1.0",
        sessionId: "sess-1",
        grantId: "grant-1",
        fencingToken: 1,
        capabilityId: "rover-1.move.translate",
        resourceId: "rover-1",
        envelopeRevision: 1,
        sequence: 1,
        issuedAtMs: 0,
        expiresAtMs: 10_000,
        params: { distanceM: 1 },
      },
      0,
    );
    expect(rover.safeState.getState()).toBe("ARMED"); // normal completion returns to ARMED, not SAFE

    // Force the device back into MOVING to make the link-loss transition meaningful.
    rover.safeState.beginMotion();
    expect(rover.safeState.getState()).toBe("MOVING");

    rover.onHostLinkLoss();
    expect(rover.safeState.getState()).toBe("SAFE");
  });
});
