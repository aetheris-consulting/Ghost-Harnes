import type { ReflexSafeState } from "@ghost-harness/contracts";

/**
 * Generic declared-safe-state controller shared by every simulated
 * device adapter (sim-rover, sim-camera, and any future device class --
 * adding one requires no change here, satisfying required test #11).
 * On Host-link loss the device transitions to its own declared safe
 * state; the value is device-specific but the mechanism is not.
 */
export class SafeStateController {
  private state: ReflexSafeState = "SAFE";

  constructor(private readonly declaredSafeState: ReflexSafeState = "SAFE") {}

  getState(): ReflexSafeState {
    return this.state;
  }

  arm(): void {
    if (this.state === "SAFE") this.state = "ARMED";
  }

  beginMotion(): void {
    if (this.state === "ARMED") this.state = "MOVING";
  }

  /** Normal end of a bounded command's motion: returns to ARMED (not to the declared safe state). */
  completeMotion(): void {
    if (this.state === "MOVING") this.state = "ARMED";
  }

  /** Host-link loss (or watchdog trip) forces the device to its declared safe state. */
  onLinkLossOrWatchdogTrip(): void {
    this.state = this.declaredSafeState;
  }

  /**
   * A latched emergency stop is terminal until an explicit external
   * reset -- it is never auto-cleared by a heartbeat resuming.
   */
  latchEstop(): void {
    this.state = "ESTOP_LATCHED";
  }

  resetFromEstop(): void {
    if (this.state === "ESTOP_LATCHED") this.state = this.declaredSafeState;
  }
}
