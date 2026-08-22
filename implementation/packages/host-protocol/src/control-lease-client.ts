import type { Clock } from "@ghost-harness/testkit";
import type { ControlLease, CoreHostLiveness } from "@ghost-harness/contracts";

export type LeaseFailureHandler = (reason: "EXPIRED" | "SEQUENCE_VIOLATION" | "STALE_LIVENESS") => void;

/**
 * Core-side control-lease timer/sequence tracker. Owns its own identity
 * and monotonic sequence space, independent of every AI2AI concept --
 * AI collaboration presence/progress must be structurally unable to
 * reach this class at all (there is no code path from
 * ai2ai-coordinator into ControlLeaseTimer; see apps/ghostd wiring).
 */
export class ControlLeaseTimer {
  private lease: ControlLease | undefined;
  private lastLivenessSeq = -1;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly clock: Clock, private readonly onFailure: LeaseFailureHandler) {}

  start(lease: ControlLease): void {
    this.lease = lease;
    this.lastLivenessSeq = -1;
  }

  /** Applies an incoming liveness signal. Returns false (and never revives) if stale/out-of-order. */
  applyLiveness(liveness: CoreHostLiveness): boolean {
    if (!this.lease || liveness.leaseId !== this.lease.leaseId) return false;
    if (liveness.sequence <= this.lastLivenessSeq) {
      this.onFailure("SEQUENCE_VIOLATION");
      return false;
    }
    if (this.clock.nowMs() >= this.lease.expiresAtMs) {
      this.onFailure("EXPIRED");
      return false;
    }
    this.lastLivenessSeq = liveness.sequence;
    return true;
  }

  isLive(): boolean {
    if (!this.lease) return false;
    return this.clock.nowMs() < this.lease.expiresAtMs;
  }

  checkExpiry(): void {
    if (this.lease && this.clock.nowMs() >= this.lease.expiresAtMs) {
      this.onFailure("EXPIRED");
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
