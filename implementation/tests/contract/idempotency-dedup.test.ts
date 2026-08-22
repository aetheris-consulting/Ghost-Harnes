import { describe, expect, it } from "vitest";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import type { EventDraft } from "@ghost-harness/contracts";

/**
 * Required test #1: appending the same idempotencyKey twice with the
 * same payload produces exactly one stream transition (one stored
 * event, one stream-version increment), asserted on count/hash -- not
 * on any log string.
 */
describe("idempotency dedup", () => {
  it("duplicate append with identical payload causes exactly one transition", async () => {
    const store = new InMemoryEventStore();
    const draft: EventDraft = {
      kind: "event_envelope",
      streamId: "commands:s1:rover-1",
      type: "command.received",
      correlationId: "cmd-1",
      producerId: "actor-1",
      producerSeq: 1,
      idempotencyKey: "idem-1",
      payload: { distanceM: 1 },
      provenance: "actor-1",
      baseStateVersion: 0,
      occurredAtMs: 1000,
    };

    const first = await store.append(draft, 0);
    const second = await store.append(draft, 0);

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.event.eventId).toBe(first.event.eventId);
    expect(await store.getStreamVersion(draft.streamId)).toBe(1);
    expect((await store.readStream(draft.streamId)).length).toBe(1);
  });
});
