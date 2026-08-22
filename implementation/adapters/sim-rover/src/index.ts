import { SafeStateController } from "@ghost-harness/simulator";
import type { AckResult, BoundedCommandRequest, CapabilityDescriptor, ResourceDescriptor } from "@ghost-harness/contracts";

/**
 * Simulated rover: translate + rotate capabilities, a declared SAFE
 * state (motors stopped), and a simple 2D pose model. No physical
 * hardware access of any kind -- pure in-process simulation.
 */
export class SimRover {
  readonly resourceId: string;
  readonly hostId: string;
  private pose = { x: 0, y: 0, headingDeg: 0 };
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
      resourceClass: "sim.rover",
      state: "DISCOVERED",
      staleness: "FRESH",
      ageMs: 0,
      capabilityIds: [`${this.resourceId}.move.translate`, `${this.resourceId}.move.rotate`],
      trustTier: "EXPERIMENTAL",
    };
  }

  capabilities(): CapabilityDescriptor[] {
    return [
      {
        kind: "capability_descriptor",
        capabilityId: `${this.resourceId}.move.translate`,
        family: "move",
        resourceId: this.resourceId,
        hostId: this.hostId,
        authorized: false,
        continuous: false,
        limits: { maxDistanceM: 5 },
      },
      {
        kind: "capability_descriptor",
        capabilityId: `${this.resourceId}.move.rotate`,
        family: "move",
        resourceId: this.resourceId,
        hostId: this.hostId,
        authorized: false,
        continuous: false,
        limits: { maxDegrees: 180 },
      },
    ];
  }

  getPose(): { x: number; y: number; headingDeg: number } {
    return { ...this.pose };
  }

  /** Executes a bounded command that already passed Ghost Core policy. Pure simulation, no I/O. */
  execute(cmd: BoundedCommandRequest, nowMs: number): AckResult {
    this.safeState.arm();
    this.safeState.beginMotion();
    if (cmd.capabilityId.endsWith(".move.translate")) {
      const distance = Number(cmd.params["distanceM"] ?? 0);
      const rad = (this.pose.headingDeg * Math.PI) / 180;
      this.pose = {
        ...this.pose,
        x: this.pose.x + distance * Math.cos(rad),
        y: this.pose.y + distance * Math.sin(rad),
      };
    } else if (cmd.capabilityId.endsWith(".move.rotate")) {
      const degrees = Number(cmd.params["degrees"] ?? 0);
      this.pose = { ...this.pose, headingDeg: (this.pose.headingDeg + degrees) % 360 };
    }
    this.safeState.completeMotion(); // normal completion returns to ARMED, not the declared safe state
    return {
      kind: "ack_result",
      commandId: cmd.commandId,
      ok: true,
      observedAtMs: nowMs,
      detail: { ...this.pose },
    };
  }

  onHostLinkLoss(): void {
    this.safeState.onLinkLossOrWatchdogTrip();
  }
}
