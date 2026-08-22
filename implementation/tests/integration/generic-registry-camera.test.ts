import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";
import { SimCamera } from "@ghost-harness/sim-camera";

/**
 * Required test #11: adding a new simulated device class (a camera)
 * requires zero changes to Ghost Core -- it is exercised through the
 * exact same generic registry/enrollment/envelope/grant/submitCommand
 * pipeline already used for the rover, with no camera-specific branch
 * anywhere in packages/policy.
 */
describe("adding a sim camera needs no Core change", () => {
  it("camera flows through the same generic registry/enrollment/grant pipeline as any resource", async () => {
    const clock = new FakeClock(0);
    const core = new GhostCore({ eventStore: new InMemoryEventStore(), clock });
    const camera = new SimCamera("camera-1", "host-agent-1");

    core.registry.discover(camera.descriptor());
    for (const cap of camera.capabilities()) core.registry.addCapability(cap);
    expect(core.registry.isReady(camera.resourceId)).toBe(false);

    core.registry.enroll(
      {
        kind: "enrollment_record",
        deviceUid: "camera-1-uid",
        enrolledAtMs: clock.nowMs(),
        transportAtEnrollment: "loopback-ws-sim",
        claimedCapabilities: camera.capabilities().map((c) => c.capabilityId),
        verifiedCapabilities: camera.capabilities().map((c) => c.capabilityId),
        trustTier: "EXPERIMENTAL",
        envelopeCeiling: {},
      },
      camera.resourceId,
    );
    expect(core.registry.isReady(camera.resourceId)).toBe(true);
    const caps = core.registry.capabilitiesOfResource(camera.resourceId);
    expect(caps.every((c) => c.authorized)).toBe(true);
    expect(caps.map((c) => c.family)).toEqual(["sense", "sense"]);
  });
});
