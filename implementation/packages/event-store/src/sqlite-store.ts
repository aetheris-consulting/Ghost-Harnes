import Database from "better-sqlite3";
import { v4 as uuid } from "uuid";
import { hashPayload, type EventDraft, type EventEnvelope } from "@ghost-harness/contracts";
import { ConcurrencyError, IdempotencyConflictError, type AppendOutcome, type EventStore } from "./types.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS events (
  global_seq INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  stream_id TEXT NOT NULL,
  stream_version INTEGER NOT NULL,
  type TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  causation_id TEXT,
  producer_id TEXT NOT NULL,
  producer_seq INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  previous_event_hash TEXT,
  provenance TEXT NOT NULL,
  base_state_version INTEGER NOT NULL,
  occurred_at_ms INTEGER NOT NULL,
  UNIQUE (stream_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_events_stream ON events(stream_id, stream_version);
`;

/** SQLite-backed EventStore. Same interface as the in-memory adapter. */
export class SqliteEventStore implements EventStore {
  private readonly db: Database.Database;

  constructor(filename: string) {
    this.db = new Database(filename);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(SCHEMA);
  }

  private currentVersion(streamId: string): number {
    const row = this.db
      .prepare<[string], { v: number | null }>(
        "SELECT MAX(stream_version) as v FROM events WHERE stream_id = ?",
      )
      .get(streamId);
    return row?.v ?? 0;
  }

  async append(draft: EventDraft, expectedVersion: number | null): Promise<AppendOutcome> {
    const payloadHash = hashPayload(draft.payload);

    const existingRow = this.db
      .prepare<[string, string]>("SELECT * FROM events WHERE stream_id = ? AND idempotency_key = ?")
      .get(draft.streamId, draft.idempotencyKey) as RawRow | undefined;

    if (existingRow) {
      if (existingRow.payload_hash !== payloadHash) {
        throw new IdempotencyConflictError(draft.streamId, draft.idempotencyKey);
      }
      return {
        event: rowToEvent(existingRow),
        streamVersion: this.currentVersion(draft.streamId),
        deduplicated: true,
      };
    }

    const txn = this.db.transaction(() => {
      const currentVersion = this.currentVersion(draft.streamId);
      if (expectedVersion !== null && expectedVersion !== currentVersion) {
        throw new ConcurrencyError(draft.streamId, expectedVersion, currentVersion);
      }

      const lastRow = this.db
        .prepare<[string]>(
          "SELECT event_id, payload_hash FROM events WHERE stream_id = ? ORDER BY stream_version DESC LIMIT 1",
        )
        .get(draft.streamId) as { event_id: string; payload_hash: string } | undefined;
      const previousEventHash = lastRow
        ? hashPayload({ e: lastRow.event_id, h: lastRow.payload_hash })
        : null;

      const eventId = uuid();
      const streamVersion = currentVersion + 1;

      this.db
        .prepare(
          `INSERT INTO events
           (event_id, stream_id, stream_version, type, correlation_id, causation_id,
            producer_id, producer_seq, idempotency_key, payload, payload_hash,
            previous_event_hash, provenance, base_state_version, occurred_at_ms)
           VALUES (@event_id, @stream_id, @stream_version, @type, @correlation_id, @causation_id,
                   @producer_id, @producer_seq, @idempotency_key, @payload, @payload_hash,
                   @previous_event_hash, @provenance, @base_state_version, @occurred_at_ms)`,
        )
        .run({
          event_id: eventId,
          stream_id: draft.streamId,
          stream_version: streamVersion,
          type: draft.type,
          correlation_id: draft.correlationId,
          causation_id: draft.causationId ?? null,
          producer_id: draft.producerId,
          producer_seq: draft.producerSeq,
          idempotency_key: draft.idempotencyKey,
          payload: JSON.stringify(draft.payload),
          payload_hash: payloadHash,
          previous_event_hash: previousEventHash,
          provenance: draft.provenance,
          base_state_version: draft.baseStateVersion,
          occurred_at_ms: draft.occurredAtMs,
        });

      const event: EventEnvelope = {
        ...draft,
        eventId,
        payloadHash,
        previousEventHash,
      };
      return { event, streamVersion };
    });

    const { event, streamVersion } = txn();
    return { event, streamVersion, deduplicated: false };
  }

  async getByIdempotencyKey(streamId: string, idempotencyKey: string): Promise<EventEnvelope | undefined> {
    const row = this.db
      .prepare<[string, string]>("SELECT * FROM events WHERE stream_id = ? AND idempotency_key = ?")
      .get(streamId, idempotencyKey) as RawRow | undefined;
    return row ? rowToEvent(row) : undefined;
  }

  async readStream(streamId: string): Promise<EventEnvelope[]> {
    const rows = this.db
      .prepare<[string]>("SELECT * FROM events WHERE stream_id = ? ORDER BY stream_version ASC")
      .all(streamId) as RawRow[];
    return rows.map(rowToEvent);
  }

  async getStreamVersion(streamId: string): Promise<number> {
    return this.currentVersion(streamId);
  }

  async readAll(): Promise<EventEnvelope[]> {
    const rows = this.db.prepare("SELECT * FROM events ORDER BY global_seq ASC").all() as RawRow[];
    return rows.map(rowToEvent);
  }

  async close(): Promise<void> {
    this.db.close();
  }
}

interface RawRow {
  event_id: string;
  stream_id: string;
  stream_version: number;
  type: string;
  correlation_id: string;
  causation_id: string | null;
  producer_id: string;
  producer_seq: number;
  idempotency_key: string;
  payload: string;
  payload_hash: string;
  previous_event_hash: string | null;
  provenance: string;
  base_state_version: number;
  occurred_at_ms: number;
}

function rowToEvent(row: RawRow): EventEnvelope {
  return {
    kind: "event_envelope",
    eventId: row.event_id,
    streamId: row.stream_id,
    type: row.type,
    correlationId: row.correlation_id,
    causationId: row.causation_id ?? undefined,
    producerId: row.producer_id,
    producerSeq: row.producer_seq,
    idempotencyKey: row.idempotency_key,
    payload: JSON.parse(row.payload),
    payloadHash: row.payload_hash,
    previousEventHash: row.previous_event_hash,
    provenance: row.provenance,
    baseStateVersion: row.base_state_version,
    occurredAtMs: row.occurred_at_ms,
  };
}
