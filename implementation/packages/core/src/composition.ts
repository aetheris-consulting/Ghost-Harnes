import type { Clock } from "@ghost-harness/testkit";
import type { EventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";
import { Ai2AiCoordinator } from "@ghost-harness/ai2ai-coordinator";
import { ControlLeaseTimer, type LeaseFailureHandler } from "@ghost-harness/host-protocol";

export interface GhostHarnessCoreOptions {
  clock: Clock;
  eventStore: EventStore;
  leaseConfig: { initialTtlMs: number; renewalTtlMs: number; hardMaxLifetimeMs: number };
  onControlLeaseFailure: LeaseFailureHandler;
}

/**
 * Top-level composition root used by apps/ghostd. Wires Ghost Core
 * policy, the AI2AI coordinator, and the Core-Host control-lease timer
 * together, but deliberately keeps them as separate objects with no
 * shared mutable state -- there is no code path by which the AI2AI
 * coordinator can reach `controlLease` (required test #17's structural
 * guarantee starts here).
 */
export class GhostHarnessCore {
  readonly policy: GhostCore;
  readonly coordinator: Ai2AiCoordinator;
  readonly controlLease: ControlLeaseTimer;

  constructor(opts: GhostHarnessCoreOptions) {
    this.policy = new GhostCore({ eventStore: opts.eventStore, clock: opts.clock });
    this.coordinator = new Ai2AiCoordinator({
      clock: opts.clock,
      eventStore: opts.eventStore,
      leaseConfig: opts.leaseConfig,
    });
    this.controlLease = new ControlLeaseTimer(opts.clock, opts.onControlLeaseFailure);
  }
}
