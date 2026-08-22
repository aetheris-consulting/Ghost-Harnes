import type { EventDraft, EventEnvelope } from "@ghost-harness/contracts";

export class ConcurrencyError extends Error {
  constructor(
    public readonly streamId: string,
    public readonly expectedVersion: number,
    public readonly actualVersion: number,
  ) {
    super(
      `concurrency conflict on stream ${streamId}: expected version ${expectedVersion}, actual ${actualVersion}`,
    );
    this.name = "ConcurrencyError";
  }
}

export class IdempotencyConflictError extends Error {
  constructor(
    public readonly streamId: string,
    public readonly idempotencyKey: string,
  ) {
    super(
      `idempotency conflict on stream ${streamId}: key ${idempotencyKey} already used with a different payload`,
    );
    this.name = "IdempotencyConflictError";
  }
}

export interface AppendOutcome {
  event: EventEnvelope;
  streamVersion: number;
  /** True when this append was a no-op replay of an already-stored idempotent event. */
  deduplicated: boolean;
}

/**
 * Append-only event store behind a narrow interface so SQLite and an
 * in-memory test double are interchangeable (coding brief S3).
 */
export interface EventStore {
  /**
   * Appends `draft` to `streamId`. If `expectedVersion` is not null, the
   * append is a compare-and-swap: it fails with ConcurrencyError unless
   * the stream is currently at exactly `expectedVersion`. If an event
   * with the same idempotencyKey already exists on the stream, the
   * append is a no-op: it returns the existing event when the payload
   * hash matches, and throws IdempotencyConflictError when it does not
   * (even before the concurrency check).
   */
  append(draft: EventDraft, expectedVersion: number | null): Promise<AppendOutcome>;

  getByIdempotencyKey(streamId: string, idempotencyKey: string): Promise<EventEnvelope | undefined>;

  readStream(streamId: string): Promise<EventEnvelope[]>;

  getStreamVersion(streamId: string): Promise<number>;

  /** All events across all streams, in global append order (used for full replay/digests). */
  readAll(): Promise<EventEnvelope[]>;

  close(): Promise<void>;
}
