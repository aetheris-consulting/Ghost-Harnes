import { SystemClock, type Clock } from "@ghost-harness/testkit";
import { ControlLeaseTimer, type LeaseFailureHandler } from "@ghost-harness/host-protocol";
import type { ControlLease, CoreHostLiveness } from "@ghost-harness/contracts";

export interface LinkMonitorConfig {
  /** If no liveness signal arrives within this window, the link is declared lost. */
  silenceTimeoutMs: number;
  pollIntervalMs: number;
}

/**
 * Host Agent-side link monitor: tracks Core-Host control-lease liveness
 * and calls `onLinkLoss` exactly once when the link is judged lost
 * (missing liveness past `silenceTimeoutMs`, or an explicit sequence
 * violation / lease expiry). Independent object from any reflex
 * watchdog -- link loss and reflex dead-man timeout are deliberately
 * separate mechanisms per the architecture's "two independent safety
 * layers" requirement.
 */
export class LinkMonitor {
  private readonly timer: ControlLeaseTimer;
  private lastSeenMs: number;
  private poll: ReturnType<typeof setInterval> | undefined;
  private failed = false;

  constructor(
    private readonly clock: Clock,
    private readonly config: LinkMonitorConfig,
    private readonly onLinkLoss: () => void,
  ) {
    const handler: LeaseFailureHandler = () => this.fail();
    this.timer = new ControlLeaseTimer(clock, handler);
    this.lastSeenMs = clock.nowMs();
  }

  start(lease: ControlLease): void {
    this.timer.start(lease);
    this.lastSeenMs = this.clock.nowMs();
    this.failed = false;
    if (this.clock instanceof SystemClock) {
      this.poll = setInterval(() => this.checkSilence(), this.config.pollIntervalMs);
    }
  }

  applyLiveness(liveness: CoreHostLiveness): boolean {
    const accepted = this.timer.applyLiveness(liveness);
    if (accepted) this.lastSeenMs = this.clock.nowMs();
    return accepted;
  }

  checkSilence(): void {
    if (this.failed) return;
    if (this.clock.nowMs() - this.lastSeenMs >= this.config.silenceTimeoutMs) {
      this.fail();
    }
  }

  private fail(): void {
    if (this.failed) return;
    this.failed = true;
    this.onLinkLoss();
  }

  isFailed(): boolean {
    return this.failed;
  }

  stop(): void {
    if (this.poll) clearInterval(this.poll);
    this.timer.stop();
  }
}
