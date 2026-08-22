import { describe, expect, it } from "vitest";
import { ResourceRegistry } from "@ghost-harness/policy";

/**
 * Required test #14: degrading or revoking a resource removes
 * authorization from every one of its capabilities (authorized flips
 * to false), and revocation additionally marks the resource REVOKED.
 */
describe("degradation and revocation remove capability authorization", () => {
  it("degrade() strips authorized from all of the resource's capabilities", () => {
    const registry = new ResourceRegistry();
    registry.discover({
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
    registry.addCapability({
      kind: "capability_descriptor",
      capabilityId: "rover-1.move.translate",
      family: "move",
      resourceId: "rover-1",
      hostId: "host-agent-1",
      authorized: false,
      continuous: false,
      limits: {},
    });
    registry.enroll(
      {
        kind: "enrollment_record",
        deviceUid: "rover-1-uid",
        enrolledAtMs: 0,
        transportAtEnrollment: "loopback-ws-sim",
        claimedCapabilities: ["rover-1.move.translate"],
        verifiedCapabilities: ["rover-1.move.translate"],
        trustTier: "EXPERIMENTAL",
        envelopeCeiling: {},
      },
      "rover-1",
    );
    expect(registry.getCapability("rover-1.move.translate")?.authorized).toBe(true);

    registry.degrade("rover-1");
    expect(registry.getCapability("rover-1.move.translate")?.authorized).toBe(false);
    expect(registry.getResource("rover-1")?.state).toBe("DEGRADED");
    expect(registry.isReady("rover-1")).toBe(false);
  });

  it("revoke() strips authorization and marks the resource REVOKED", () => {
    const registry = new ResourceRegistry();
    registry.discover({
      kind: "resource_descriptor",
      resourceId: "camera-1",
      hostId: "host-agent-1",
      resourceClass: "sim.camera",
      state: "DISCOVERED",
      staleness: "FRESH",
      ageMs: 0,
      capabilityIds: ["camera-1.sense.capture"],
      trustTier: "EXPERIMENTAL",
    });
    registry.addCapability({
      kind: "capability_descriptor",
      capabilityId: "camera-1.sense.capture",
      family: "sense",
      resourceId: "camera-1",
      hostId: "host-agent-1",
      authorized: false,
      continuous: false,
      limits: {},
    });
    registry.enroll(
      {
        kind: "enrollment_record",
        deviceUid: "camera-1-uid",
        enrolledAtMs: 0,
        transportAtEnrollment: "loopback-ws-sim",
        claimedCapabilities: ["camera-1.sense.capture"],
        verifiedCapabilities: ["camera-1.sense.capture"],
        trustTier: "EXPERIMENTAL",
        envelopeCeiling: {},
      },
      "camera-1",
    );

    registry.revoke("camera-1");
    expect(registry.getCapability("camera-1.sense.capture")?.authorized).toBe(false);
    expect(registry.getResource("camera-1")?.state).toBe("REVOKED");
  });
});
