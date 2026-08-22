import type { BoundedCommandRequest, OperationalEnvelope } from "@ghost-harness/contracts";
import { envelopeIsTighterOrEqual } from "@ghost-harness/contracts";

export type QueuedCommandStatus = "QUEUED" | "INVALIDATED" | "DISPATCHED" | "REJECTED";

export interface QueuedCommand {
  command: BoundedCommandRequest;
  status: QueuedCommandStatus;
  /**
   * The actor that submitted this command. Retained so that `dispatch()` can
   * re-resolve that actor's grant at dispatch time rather than trusting the
   * approval recorded at submit time (audit finding F2).
   */
  actorId: string;
}

function fitsEnvelope(cmd: BoundedCommandRequest, envelope: OperationalEnvelope): boolean {
  const speed = cmd.params["speedMps"];
  const distance = cmd.params["distanceM"];
  if (typeof speed === "number" && speed > envelope.mobility.maxSpeedMps) return false;
  if (typeof distance === "number" && distance > envelope.mobility.maxDistancePerCommandM) return false;
  return true;
}

/**
 * Owns the current operational envelope per resource and the queue of
 * not-yet-dispatched commands bound to it. Tightening the envelope
 * (required test #13) re-validates every still-queued command: ones
 * that no longer fit are invalidated; ones that still fit are rebound
 * to the new revision.
 */
export class EnvelopeManager {
  private readonly current = new Map<string, OperationalEnvelope>();
  private readonly queue = new Map<string, QueuedCommand>();
  private readonly lastRevisionTightened = new Map<string, boolean>();

  setEnvelope(resourceId: string, envelope: OperationalEnvelope): void {
    const prev = this.current.get(resourceId);
    if (prev && envelope.revision <= prev.revision) {
      throw new Error(
        `envelope revision must strictly increase (prev=${prev.revision}, next=${envelope.revision})`,
      );
    }
    this.current.set(resourceId, envelope);
    if (prev) {
      // Every revision -- tightening or loosening -- rebinds the queue to the
      // new revision and drops anything that no longer fits. `tightened` is
      // recorded for audit only; it must never gate the revalidation itself.
      this.lastRevisionTightened.set(resourceId, envelopeIsTighterOrEqual(envelope, prev));
      this.revalidateQueueFor(resourceId, envelope);
    }
  }

  /** Whether the most recent revision for `resourceId` was a tightening (audit signal only). */
  wasLastRevisionTightening(resourceId: string): boolean | undefined {
    return this.lastRevisionTightened.get(resourceId);
  }

  getEnvelope(resourceId: string): OperationalEnvelope | undefined {
    return this.current.get(resourceId);
  }

  enqueue(command: BoundedCommandRequest, actorId: string): void {
    this.queue.set(command.commandId, { command, status: "QUEUED", actorId });
  }

  get(commandId: string): QueuedCommand | undefined {
    return this.queue.get(commandId);
  }

  markDispatched(commandId: string): void {
    const q = this.queue.get(commandId);
    if (q) this.queue.set(commandId, { ...q, status: "DISPATCHED" });
  }

  markRejected(commandId: string): void {
    const q = this.queue.get(commandId);
    if (q) this.queue.set(commandId, { ...q, status: "REJECTED" });
  }

  private revalidateQueueFor(resourceId: string, envelope: OperationalEnvelope): void {
    for (const [commandId, q] of this.queue) {
      if (q.status !== "QUEUED" || q.command.resourceId !== resourceId) continue;
      if (fitsEnvelope(q.command, envelope)) {
        this.queue.set(commandId, {
          status: "QUEUED",
          actorId: q.actorId,
          command: { ...q.command, envelopeRevision: envelope.revision },
        });
      } else {
        this.queue.set(commandId, { ...q, status: "INVALIDATED" });
      }
    }
  }
}
