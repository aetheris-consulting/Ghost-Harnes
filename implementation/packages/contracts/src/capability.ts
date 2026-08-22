import { z } from "zod";

/** Seven capability families from the architecture (v0.2 S8, S5.3). */
export const CapabilityFamilySchema = z.enum([
  "sense",
  "orient",
  "move",
  "manipulate",
  "communicate",
  "maintain",
  "safety",
]);
export type CapabilityFamily = z.infer<typeof CapabilityFamilySchema>;

export const StalenessSchema = z.enum(["FRESH", "AGING", "STALE", "DEAD"]);
export type Staleness = z.infer<typeof StalenessSchema>;

/** Semantic capability descriptor -- what the AI is offered, never a raw device handle. */
export const CapabilityDescriptorSchema = z.object({
  kind: z.literal("capability_descriptor"),
  capabilityId: z.string().min(1), // e.g. "move.translate"
  family: CapabilityFamilySchema,
  resourceId: z.string().min(1),
  hostId: z.string().min(1),
  /** True only if this capability has survived Zero Gate + envelope binding. */
  authorized: z.boolean(),
  continuous: z.boolean(),
  representationSchema: z.string().optional(),
  limits: z.record(z.union([z.number(), z.string(), z.boolean()])).default({}),
});
export type CapabilityDescriptor = z.infer<typeof CapabilityDescriptorSchema>;

export const ResourceStateSchema = z.enum([
  "DISCOVERED",
  "GRANTED",
  "DEGRADED",
  "SUSPENDED",
  "REVOKED",
]);
export type ResourceState = z.infer<typeof ResourceStateSchema>;

export const ResourceDescriptorSchema = z.object({
  kind: z.literal("resource_descriptor"),
  resourceId: z.string().min(1),
  hostId: z.string().min(1),
  resourceClass: z.string().min(1),
  state: ResourceStateSchema,
  staleness: StalenessSchema,
  ageMs: z.number().int().nonnegative(),
  capabilityIds: z.array(z.string().min(1)).default([]),
  trustTier: z.enum(["CERTIFIED", "VERIFIED", "EXPERIMENTAL"]),
});
export type ResourceDescriptor = z.infer<typeof ResourceDescriptorSchema>;

export const HostDescriptorSchema = z.object({
  kind: z.literal("host_descriptor"),
  hostId: z.string().min(1),
  hostClass: z.string().min(1),
  online: z.boolean(),
  lastHeartbeatMs: z.number().int().nonnegative(),
});
export type HostDescriptor = z.infer<typeof HostDescriptorSchema>;

export const EnrollmentRecordSchema = z.object({
  kind: z.literal("enrollment_record"),
  deviceUid: z.string().min(1), // sha256(vid:pid:serial:pubkey) equivalent in simulator
  enrolledAtMs: z.number().int().nonnegative(),
  transportAtEnrollment: z.string().min(1),
  claimedCapabilities: z.array(z.string().min(1)),
  verifiedCapabilities: z.array(z.string().min(1)),
  trustTier: z.enum(["CERTIFIED", "VERIFIED", "EXPERIMENTAL"]),
  envelopeCeiling: z.record(z.union([z.number(), z.string(), z.boolean()])).default({}),
});
export type EnrollmentRecord = z.infer<typeof EnrollmentRecordSchema>;
