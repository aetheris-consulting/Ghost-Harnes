import { z } from "zod";

/** State Transition Record -- append-only evidence for every consequential request. */
export const StateTransitionRecordSchema = z.object({
  kind: z.literal("state_transition_record"),
  transitionId: z.string().min(1),
  seq: z.number().int().nonnegative(),
  correlationId: z.string().min(1),
  preState: z.record(z.unknown()),
  action: z.object({
    type: z.string().min(1),
    params: z.record(z.union([z.number(), z.string(), z.boolean()])).default({}),
  }),
  interstitial: z.array(z.record(z.unknown())).default([]),
  postState: z.record(z.unknown()),
  result: z.enum(["COMPLETED", "ABORTED", "REFLEX_OVERRIDE", "RESOURCE_LOST", "DENIED"]),
  reason: z.string().default(""),
  next: z.string().default(""),
  recordedAtMs: z.number().int().nonnegative(),
});
export type StateTransitionRecord = z.infer<typeof StateTransitionRecordSchema>;
