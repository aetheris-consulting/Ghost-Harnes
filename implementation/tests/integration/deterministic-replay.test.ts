import { describe, expect, it } from "vitest";
import { InMemoryEventStore, replay, canonicalStateHash } from "@ghost-harness/event-store";
import type { EventDraft } from "@ghost-harness/contracts";

/**
 * Required test #7: replaying the same event log twice always produces
 * the same canonical-state hash (deterministic replay).
 */
describe("deterministic replay", () => {
  it("replaying the same events twice yields an identical state hash", async () => {
    const store = new InMemoryEventStore();
    const drafts: EventDraft[] = [
      {
        kind: "event_envelope",
        streamId: "resource:rover-1",
        type: "resource.state_changed",
        correlationId: "c1",
        producerId: "core",
        producerSeq: 1,
        idempotencyKey: "k1",
        payload: { resourceId: "rover-1", to: "GRANTED" },
        provenance: "core",
        baseStateVersion: 0,
        occurredAtMs: 1,
      },
      {
        kind: "event_envelope",
        streamId: "envelope:rover-1",
        type: "envelope.revised",
        correlationId: "c2",
        producerId: "core",
        producerSeq: 1,
        idempotencyKey: "k2",
        payload: { envelopeId: "env-1", revision: 1 },
        provenance: "core",
        baseStateVersion: 0,
        occurredAtMs: 2,
      },
      {
        kind: "event_envelope",
        streamId: "str:rover-1",
        type: "str.recorded",
        correlationId: "c3",
        producerId: "core",
        producerSeq: 1,
        idempotencyKey: "k3",
        payload: {},
        provenance: "core",
        baseStateVersion: 0,
        occurredAtMs: 3,
      },
    ];
    // Each draft targets a DIFFERENT stream, so every append is the first
    // (and only) event on its own stream -- expectedVersion is 0 each time.
    for (const d of drafts) {
      await store.append(d, 0);
    }

    const events = await store.readAll();
    const hash1 = canonicalStateHash(replay(events));
    const hash2 = canonicalStateHash(replay(events));
    expect(hash1).toBe(hash2);

    const state = replay(events);
    expect(state.eventCount).toBe(3);
    expect(state.strCount).toBe(1);
    expect(state.resourceStates["rover-1"]).toBe("GRANTED");
    expect(state.envelopeRevisions["env-1"]).toBe(1);
  });
});
