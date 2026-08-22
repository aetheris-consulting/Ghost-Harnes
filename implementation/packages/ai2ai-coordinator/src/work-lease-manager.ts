import { v4 as uuid } from "uuid";
import type { Clock } from "@ghost-harness/testkit";
import type { AdapterPresence, ProgressCheckpoint, WorkLease } from "@ghost-harness/contracts";

export interface WorkLeaseConfig {
  /** Initial lease duration granted on creation. */
  initialTtlMs: number;
  /** Each accepted, evidence-bearing checkpoint may extend the lease by this much. */
  renewalTtlMs: number;
  /** No renewal may ever push expiry past created-time + this bound. */
  hardMaxLifetimeMs: number;
}

/**
 * Owns work-lease lifecycle for one attempt lineage. This is the exact
 * mechanism required tests #3/#4/#5 exercise: presence (adapter-alive
 * signalling) can NEVER renew a lease -- only accepted progress
 * checkpoints can, and only up to a hard bound that presence cannot
 * extend either.
 */
export class WorkLeaseManager {
  private readonly leases = new Map<string, WorkLease>();
  private readonly seenPresenceSeq = new Map<string, number>();
  private readonly seenCheckpointSeq = new Map<string, number>();

  constructor(private readonly clock: Clock, private readonly config: WorkLeaseConfig) {}

  create(attemptId: string, fencingToken: number): WorkLease {
    const now = this.clock.nowMs();
    const lease: WorkLease = {
      kind: "work_lease",
      leaseId: uuid(),
      attemptId,
      fencingToken,
      grantedAtMs: now,
      expiresAtMs: Math.min(now + this.config.initialTtlMs, now + this.config.hardMaxLifetimeMs),
      hardMaxExpiresAtMs: now + this.config.hardMaxLifetimeMs,
      renewalCount: 0,
      released: false,
    };
    this.leases.set(lease.leaseId, lease);
    return lease;
  }

  get(leaseId: string): WorkLease | undefined {
    return this.leases.get(leaseId);
  }

  isLive(leaseId: string): boolean {
    const lease = this.leases.get(leaseId);
    if (!lease || lease.released) return false;
    return this.clock.nowMs() < lease.expiresAtMs;
  }

  /**
   * Records adapter presence. Deliberately a complete no-op on the
   * lease itself: reordered or duplicate presence, and presence sent
   * without any accepted evidence, can never extend expiry (tests #3, #4).
   */
  recordPresence(presence: AdapterPresence): { accepted: boolean } {
    const last = this.seenPresenceSeq.get(presence.attemptId) ?? -1;
    if (presence.presenceSeq <= last) {
      return { accepted: false }; // reordered / duplicate -- ignored, no lease effect either way
    }
    this.seenPresenceSeq.set(presence.attemptId, presence.presenceSeq);
    return { accepted: true }; // "accepted" only means we recorded liveness bookkeeping, not the lease
  }

  /**
   * Records an evidence-bearing progress checkpoint. Only this path can
   * renew a lease, strictly bounded by hardMaxExpiresAtMs.
   */
  recordProgress(checkpoint: ProgressCheckpoint): { renewed: boolean; lease: WorkLease | undefined } {
    const lease = this.leases.get(checkpoint.leaseId);
    if (!lease || lease.released) return { renewed: false, lease };

    const lastSeq = this.seenCheckpointSeq.get(checkpoint.attemptId) ?? -1;
    if (checkpoint.checkpointSeq <= lastSeq) {
      return { renewed: false, lease }; // reordered/duplicate checkpoint: ignored
    }
    this.seenCheckpointSeq.set(checkpoint.attemptId, checkpoint.checkpointSeq);

    if (!this.isLive(lease.leaseId)) {
      return { renewed: false, lease }; // already expired: cannot resurrect
    }

    const now = this.clock.nowMs();
    const proposedExpiry = now + this.config.renewalTtlMs;
    const boundedExpiry = Math.min(proposedExpiry, lease.hardMaxExpiresAtMs);
    const renewed: WorkLease = {
      ...lease,
      expiresAtMs: boundedExpiry,
      renewalCount: lease.renewalCount + 1,
    };
    this.leases.set(lease.leaseId, renewed);
    return { renewed: true, lease: renewed };
  }

  release(leaseId: string): void {
    const lease = this.leases.get(leaseId);
    if (lease) this.leases.set(leaseId, { ...lease, released: true });
  }

  /** Every lease still technically live drops to expired-and-released on process restart (ADR-0004). */
  wipeAllOnRestart(): void {
    this.leases.clear();
    this.seenPresenceSeq.clear();
    this.seenCheckpointSeq.clear();
  }
}
