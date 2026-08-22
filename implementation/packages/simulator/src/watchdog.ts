import type { Clock } from "@ghost-harness/testkit";
import type { HostReflexHeartbeat } from "@ghost-harness/contracts";

export interface WatchdogConfig {
  timeoutMs: number;
}

/**
 * Dead-man watchdog for one Host<->reflex link. Only accepts
 * `HostReflexHeartbeat` values that match the current hostId/leaseId
 * and carry a strictly increasing sequence -- there is no method that
 * takes an AI2AI presence/progress object, so that traffic is
 * structurally unable to refresh this timer (required test #17). Any
 * heartbeat that is unknown-shaped, for the wrong lease, or
 * out-of-sequence is rejected without touching `lastAcceptedAtMs`
 * (required test #16).
 */
export class ReflexWatchdog {
  private lastAcceptedAtMs: number;
  private lastAcceptedSeq = -1;
  private tripped = false;

  constructor(
    private readonly clock: Clock,
    private readonly hostId: string,
    private readonly leaseId: string,
    private readonly config: WatchdogConfig,
    private readonly onTrip: () => void,
  ) {
    this.lastAcceptedAtMs = clock.nowMs();
  }

  /** Returns true only if the heartbeat was accepted and refreshed the timer. */
  acceptHeartbeat(hb: HostReflexHeartbeat): boolean {
    if (this.tripped) return false;
    if (hb.hostId !== this.hostId || hb.leaseId !== this.leaseId) return false;
    if (hb.sequence <= this.lastAcceptedSeq) return false;
    this.lastAcceptedSeq = hb.sequence;
    this.lastAcceptedAtMs = this.clock.nowMs();
    return true;
  }

  /** Call periodically (or after any clock advance in tests) to evaluate the dead-man condition. */
  checkTimeout(): boolean {
    if (this.tripped) return true;
    if (this.clock.nowMs() - this.lastAcceptedAtMs >= this.config.timeoutMs) {
      this.tripped = true;
      this.onTrip();
      return true;
    }
    return false;
  }

  isTripped(): boolean {
    return this.tripped;
  }

  reset(): void {
    this.tripped = false;
    this.lastAcceptedAtMs = this.clock.nowMs();
    this.lastAcceptedSeq = -1;
  }
}
