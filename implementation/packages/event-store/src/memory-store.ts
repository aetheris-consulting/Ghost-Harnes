import { v4 as uuid } from "uuid";
import { hashPayload, type EventDraft, type EventEnvelope } from "@ghost-harness/contracts";
import { ConcurrencyError, IdempotencyConflictError, type AppendOutcome, type EventStore } from "./types.js";

interface StreamState {
  events: EventEnvelope[];
  byIdempotencyKey: Map<string, EventEnvelope>;
}

/**
 * Simple, dependency-free in-memory EventStore used by unit tests. Same
 * semantics as the SQLite implementation: atomic-enough for single
 * process/no-concurrency test execution, monotonic stream version,
 * idempotency dedup, payload + previous-event hash chaining.
 */
export class InMemoryEventStore implements EventStore {
  private readonly streams = new Map<string, StreamState>();
  private readonly globalOrder: EventEnvelope[] = [];

  private getOrCreateStream(streamId: string): StreamState {
    let s = this.streams.get(streamId);
    if (!s) {
      s = { events: [], byIdempotencyKey: new Map() };
      this.streams.set(streamId, s);
    }
    return s;
  }

  async append(draft: EventDraft, expectedVersion: number | null): Promise<AppendOutcome> {
    const stream = this.getOrCreateStream(draft.streamId);
    const currentVersion = stream.events.length;

    const existing = stream.byIdempotencyKey.get(draft.idempotencyKey);
    const payloadHash = hashPayload(draft.payload);
    if (existing) {
      if (existing.payloadHash !== payloadHash) {
        throw new IdempotencyConflictError(draft.streamId, draft.idempotencyKey);
      }
      return { event: existing, streamVersion: currentVersion, deduplicated: true };
    }

    if (expectedVersion !== null && expectedVersion !== currentVersion) {
      throw new ConcurrencyError(draft.streamId, expectedVersion, currentVersion);
    }

    const previousEventHash = stream.events.length > 0
      ? hashPayload({ e: stream.events[stream.events.length - 1]!.eventId, h: stream.events[stream.events.length - 1]!.payloadHash })
      : null;

    const event: EventEnvelope = {
      ...draft,
      eventId: uuid(),
      payloadHash,
      previousEventHash,
    };

    stream.events.push(event);
    stream.byIdempotencyKey.set(draft.idempotencyKey, event);
    this.globalOrder.push(event);

    return { event, streamVersion: stream.events.length, deduplicated: false };
  }

  async getByIdempotencyKey(streamId: string, idempotencyKey: string): Promise<EventEnvelope | undefined> {
    return this.streams.get(streamId)?.byIdempotencyKey.get(idempotencyKey);
  }

  async readStream(streamId: string): Promise<EventEnvelope[]> {
    return [...(this.streams.get(streamId)?.events ?? [])];
  }

  async getStreamVersion(streamId: string): Promise<number> {
    return this.streams.get(streamId)?.events.length ?? 0;
  }

  async readAll(): Promise<EventEnvelope[]> {
    return [...this.globalOrder];
  }

  async close(): Promise<void> {
    // nothing to release
  }
}
