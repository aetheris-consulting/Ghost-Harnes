import { z } from "zod";

/**
 * Append-only event envelope. Every mutation to canonical state passes
 * through one of these. correlationId links a business operation across
 * many events; causationId points at the event that directly produced
 * this one; producerSeq is the emitting producer's local monotonic
 * counter (used for out-of-order/duplicate detection independent of the
 * store's own stream version).
 */
export const EventEnvelopeSchema = z.object({
  kind: z.literal("event_envelope"),
  eventId: z.string().min(1),
  streamId: z.string().min(1),
  type: z.string().min(1),
  correlationId: z.string().min(1),
  causationId: z.string().min(1).optional(),
  producerId: z.string().min(1),
  producerSeq: z.number().int().nonnegative(),
  idempotencyKey: z.string().min(1),
  payload: z.record(z.unknown()),
  payloadHash: z.string().min(1),
  previousEventHash: z.string().min(1).nullable(),
  provenance: z.string().min(1),
  baseStateVersion: z.number().int().nonnegative(),
  occurredAtMs: z.number().int().nonnegative(),
});
export type EventEnvelope = z.infer<typeof EventEnvelopeSchema>;

/** What the caller supplies before the store assigns storage-level fields. */
export const EventDraftSchema = EventEnvelopeSchema.omit({
  eventId: true,
  payloadHash: true,
  previousEventHash: true,
});
export type EventDraft = z.infer<typeof EventDraftSchema>;

/** A canonical-state patch proposal, subject to compare-and-swap against baseStateVersion. */
export const CanonicalStatePatchSchema = z.object({
  kind: z.literal("canonical_state_patch"),
  patchId: z.string().min(1),
  streamId: z.string().min(1),
  baseStateVersion: z.number().int().nonnegative(),
  fencingToken: z.number().int().nonnegative(),
  operations: z.array(
    z.object({
      op: z.enum(["set", "merge", "delete"]),
      path: z.string().min(1),
      value: z.unknown().optional(),
    }),
  ),
});
export type CanonicalStatePatch = z.infer<typeof CanonicalStatePatchSchema>;
