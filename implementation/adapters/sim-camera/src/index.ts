import { SafeStateController } from "@ghost-harness/simulator";
import type { AckResult, BoundedCommandRequest, CapabilityDescriptor, ResourceDescriptor } from "@ghost-harness/contracts";

/**
 * Simulated camera: a `sense.capture` capability plus pan/tilt. Added
 * purely as another resourceClass in the generic registry -- Ghost
 * Core required zero domain changes to support it (required test #11).
 */
export class SimCamera {
  readonly resourceId: string;
  readonly hostId: string;
  private pan = 0;
  private tilt = 0;
  readonly safeState = new SafeStateController("SAFE");

  constructor(resourceId: string, hostId: string) {
    this.resourceId = resourceId;
    this.hostId = hostId;
  }

  descriptor(): ResourceDescriptor {
    return {
      kind: "resource_descriptor",
      resourceId: this.resourceId,
      hostId: this.hostId,
      resourceClass: "sim.camera",
      state: "DISCOVERED",
      staleness: "FRESH",
      ageMs: 0,
      capabilityIds: [`${this.resourceId}.sense.capture`, `${this.resourceId}.sense.pan_tilt`],
      trustTier: "EXPERIMENTAL",
    };
  }

  capabilities(): CapabilityDescriptor[] {
    return [
      {
        kind: "capability_descriptor",
        capabilityId: `${this.resourceId}.sense.capture`,
        family: "sense",
        resourceId: this.resourceId,
        hostId: this.hostId,
        authorized: false,
        continuous: false,
        limits: {},
      },
      {
        kind: "capability_descriptor",
        capabilityId: `${this.resourceId}.sense.pan_tilt`,
        family: "sense",
        resourceId: this.resourceId,
        hostId: this.hostId,
        authorized: false,
        continuous: false,
        limits: { maxPanDeg: 90, maxTiltDeg: 45 },
      },
    ];
  }

  getOrientation(): { pan: number; tilt: number } {
    return { pan: this.pan, tilt: this.tilt };
  }

  execute(cmd: BoundedCommandRequest, nowMs: number): AckResult {
    if (cmd.capabilityId.endsWith(".sense.pan_tilt")) {
      this.pan = Number(cmd.params["panDeg"] ?? this.pan);
      this.tilt = Number(cmd.params["tiltDeg"] ?? this.tilt);
    }
    return {
      kind: "ack_result",
      commandId: cmd.commandId,
      ok: true,
      observedAtMs: nowMs,
      detail: { pan: this.pan, tilt: this.tilt },
    };
  }

  onHostLinkLoss(): void {
    this.safeState.onLinkLossOrWatchdogTrip();
  }
}
