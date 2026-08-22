import { z } from "zod";

/** Bounded command request -- the only thing that may cross the Host Interface. */
export const BoundedCommandRequestSchema = z.object({
  kind: z.literal("bounded_command_request"),
  commandId: z.string().min(1),
  idempotencyKey: z.string().min(1),
  protocolVersion: z.literal("1.0"),
  sessionId: z.string().min(1),
  grantId: z.string().min(1),
  fencingToken: z.number().int().nonnegative(),
  capabilityId: z.string().min(1), // e.g. "move.translate"
  resourceId: z.string().min(1),
  envelopeRevision: z.number().int().nonnegative(),
  sequence: z.number().int().nonnegative(),
  issuedAtMs: z.number().int().nonnegative(),
  expiresAtMs: z.number().int().nonnegative(),
  params: z.record(z.union([z.number(), z.string(), z.boolean()])),
}).refine((c) => c.expiresAtMs > c.issuedAtMs, {
  message: "bounded_command_request.expiresAtMs must be after issuedAtMs",
});
export type BoundedCommandRequest = z.infer<typeof BoundedCommandRequestSchema>;

export const CommandRejectionReasonSchema = z.enum([
  "MALFORMED",
  "UNKNOWN_VERSION",
  "UNAUTHORIZED",
  "EXPIRED",
  "OUT_OF_RANGE",
  "OUT_OF_SEQUENCE",
  "DUPLICATE_IDEMPOTENCY_CONFLICT",
  "ENVELOPE_VIOLATION",
  "RESOURCE_UNAVAILABLE",
  "NO_LIVE_GRANT",
]);
export type CommandRejectionReason = z.infer<typeof CommandRejectionReasonSchema>;

export const PolicyDecisionSchema = z.object({
  kind: z.literal("policy_decision"),
  decisionId: z.string().min(1),
  commandId: z.string().min(1),
  decidedAtMs: z.number().int().nonnegative(),
  allow: z.boolean(),
  reasons: z.array(CommandRejectionReasonSchema).default([]),
});
export type PolicyDecision = z.infer<typeof PolicyDecisionSchema>;

export const DispatchRecordSchema = z.object({
  kind: z.literal("dispatch_record"),
  dispatchId: z.string().min(1),
  commandId: z.string().min(1),
  dispatchedAtMs: z.number().int().nonnegative(),
  hostId: z.string().min(1),
});
export type DispatchRecord = z.infer<typeof DispatchRecordSchema>;

export const AckResultSchema = z.object({
  kind: z.literal("ack_result"),
  commandId: z.string().min(1),
  ok: z.boolean(),
  observedAtMs: z.number().int().nonnegative(),
  detail: z.record(z.union([z.number(), z.string(), z.boolean()])).default({}),
});
export type AckResult = z.infer<typeof AckResultSchema>;

export const FaultRecordSchema = z.object({
  kind: z.literal("fault_record"),
  faultId: z.string().min(1),
  code: z.string().min(1),
  severity: z.enum(["INFO", "WARN", "CRITICAL"]),
  raisedAtMs: z.number().int().nonnegative(),
  resourceId: z.string().optional(),
});
export type FaultRecord = z.infer<typeof FaultRecordSchema>;
