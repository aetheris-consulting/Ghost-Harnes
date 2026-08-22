import { describe, expect, it } from "vitest";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { IdempotencyConflictError } from "@ghost-harness/event-store";
import type { EventDraft } from "@ghost-harness/contracts";

/**
 * Required test #2: the same idempotencyKey used with a different
 * payload must throw IdempotencyConflictError and must not create a
 * second stream transition.
 */
describe("idempotency conflict", () => {
  it("same key, different payload throws and leaves stream version unchanged", async () => {
    const store = new InMemoryEventStore();
    const streamId = "commands:s1:rover-1";
    const base: Omit<EventDraft, "payload"> = {
      kind: "event_envelope",
      streamId,
      type: "command.received",
      correlationId: "cmd-1",
      producerId: "actor-1",
      producerSeq: 1,
      idempotencyKey: "idem-1",
      provenance: "actor-1",
      baseStateVersion: 0,
      occurredAtMs: 1000,
    };

    await store.append({ ...base, payload: { distanceM: 1 } }, 0);

    await expect(store.append({ ...base, payload: { distanceM: 2 } }, 0)).rejects.toBeInstanceOf(
      IdempotencyConflictError,
    );
    expect(await store.getStreamVersion(streamId)).toBe(1);
  });
});
