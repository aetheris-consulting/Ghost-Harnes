import { z } from "zod";

/**
 * AI2AI collaboration contracts layered on top of the official A2A v1.0
 * task lifecycle. These are the "Ghost extension" objects referenced in
 * the coding brief S1/S2: Ghost work-lease conditions live here, not as
 * invented A2A TaskState values. The underlying wire task always uses
 * the official A2A TaskState enum (SCREAMING_SNAKE_CASE) via
 * @a2a-js/sdk; these types are carried inside task/artifact metadata.
 */

export const CollaborationCharterSchema = z.object({
  kind: z.literal("collaboration_charter"),
  charterId: z.string().min(1),
  taskId: z.string().min(1),
  objective: z.string().min(1),
  requiredReview: z.literal(true),
  createdAtMs: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
});
export type CollaborationCharter = z.infer<typeof CollaborationCharterSchema>;

export const AttemptStatusSchema = z.enum([
  "OPEN",
  "SUBMITTED",
  "ACCEPTED",
  "REWORK",
  "REJECTED",
  "ORPHANED",
]);
export type AttemptStatus = z.infer<typeof AttemptStatusSchema>;

export const AttemptSchema = z.object({
  kind: z.literal("attempt"),
  attemptId: z.string().min(1),
  charterId: z.string().min(1),
  attemptNumber: z.number().int().positive(),
  providerAdapterId: z.string().min(1),
  status: AttemptStatusSchema,
  leaseId: z.string().min(1),
  createdAtMs: z.number().int().nonnegative(),
});
export type Attempt = z.infer<typeof AttemptSchema>;

/**
 * Provider-adapter presence: "I am alive / waiting on the provider."
 * Distinct from progress. Presence alone must never renew a work lease.
 */
export const AdapterPresenceSchema = z.object({
  kind: z.literal("adapter_presence"),
  attemptId: z.string().min(1),
  providerAdapterId: z.string().min(1),
  state: z.enum(["ALIVE", "WAITING_ON_PROVIDER"]),
  sentAtMs: z.number().int().nonnegative(),
  presenceSeq: z.number().int().nonnegative(),
});
export type AdapterPresence = z.infer<typeof AdapterPresenceSchema>;

/** A fencing token is a strictly increasing integer scoped to one work lease lineage. */
export const FencingTokenSchema = z.number().int().nonnegative();
export type FencingToken = z.infer<typeof FencingTokenSchema>;

export const WorkLeaseSchema = z.object({
  kind: z.literal("work_lease"),
  leaseId: z.string().min(1),
  attemptId: z.string().min(1),
  fencingToken: FencingTokenSchema,
  grantedAtMs: z.number().int().nonnegative(),
  expiresAtMs: z.number().int().nonnegative(),
  /** Hard bound: no amount of renewal may push expiry past this, ever. */
  hardMaxExpiresAtMs: z.number().int().nonnegative(),
  renewalCount: z.number().int().nonnegative().default(0),
  released: z.boolean().default(false),
}).refine((l) => l.expiresAtMs <= l.hardMaxExpiresAtMs, {
  message: "work_lease.expiresAtMs may never exceed hardMaxExpiresAtMs",
});
export type WorkLease = z.infer<typeof WorkLeaseSchema>;

/**
 * Evidence-bearing progress/checkpoint. Only these (never bare presence)
 * may renew a work lease, and only up to the lease's hard bound.
 */
export const ProgressCheckpointSchema = z.object({
  kind: z.literal("progress_checkpoint"),
  attemptId: z.string().min(1),
  leaseId: z.string().min(1),
  checkpointSeq: z.number().int().nonnegative(),
  evidenceHash: z.string().min(1),
  evidenceSummary: z.string().min(1),
  reportedAtMs: z.number().int().nonnegative(),
});
export type ProgressCheckpoint = z.infer<typeof ProgressCheckpointSchema>;

export const ArtifactSchema = z.object({
  kind: z.literal("artifact"),
  artifactId: z.string().min(1),
  attemptId: z.string().min(1),
  contentAddress: z.string().min(1), // sha256 of content
  producedAtMs: z.number().int().nonnegative(),
  fencingTokenAtProduction: FencingTokenSchema,
  /** True once orphaned: preserved for audit but never merges into canonical state. */
  orphaned: z.boolean().default(false),
  provenance: z.object({
    providerAdapterId: z.string().min(1),
    accountId: z.string().min(1).optional(),
  }),
  /**
   * An accepted artifact never itself carries resource authority. It is
   * inert data until Ghost Core separately issues a grant.
   */
  grantsResourceAuthority: z.literal(false),
});
export type Artifact = z.infer<typeof ArtifactSchema>;

export const ReviewOutcomeSchema = z.enum(["ACCEPT", "REWORK", "REJECT", "INDETERMINATE"]);
export type ReviewOutcome = z.infer<typeof ReviewOutcomeSchema>;

export const ReviewSchema = z.object({
  kind: z.literal("review"),
  reviewId: z.string().min(1),
  artifactId: z.string().min(1),
  reviewerAdapterId: z.string().min(1),
  outcome: ReviewOutcomeSchema,
  reviewedAtMs: z.number().int().nonnegative(),
  notes: z.string().default(""),
});
export type Review = z.infer<typeof ReviewSchema>;

export const HandoffSchema = z.object({
  kind: z.literal("handoff"),
  handoffId: z.string().min(1),
  charterId: z.string().min(1),
  fromProviderAdapterId: z.string().min(1),
  toProviderAdapterId: z.string().min(1),
  leaseReleasedAtMs: z.number().int().nonnegative(),
  preservedProvenanceOf: z.array(z.string().min(1)),
  /** Handoff transfers no authority -- only artifact provenance. */
  transfersAuthority: z.literal(false),
});
export type Handoff = z.infer<typeof HandoffSchema>;
