import { z } from "zod";

/**
 * Experience export/import manifest. Transfers evidence (STRs, events,
 * resource-graph history) but MUST NOT transfer credentials, grants,
 * leases, trust tiers, or armed state (Architecture v0.2 S13; brief S4).
 */
export const ExperienceManifestSchema = z.object({
  kind: z.literal("experience_manifest"),
  manifestId: z.string().min(1),
  sessionId: z.string().min(1),
  exportedAtMs: z.number().int().nonnegative(),
  transitionIds: z.array(z.string().min(1)),
  eventIds: z.array(z.string().min(1)),
  /** Explicit denial list, kept even though these fields are never populated. */
  excludes: z.object({
    credentials: z.literal(true),
    authorizationGrants: z.literal(true),
    workLeases: z.literal(true),
    controlLeases: z.literal(true),
    trustTiers: z.literal(true),
    armedState: z.literal(true),
  }),
  contentHash: z.string().min(1),
});
export type ExperienceManifest = z.infer<typeof ExperienceManifestSchema>;

export const FORBIDDEN_EXPERIENCE_FIELDS = [
  "credential",
  "credentials",
  "grant",
  "grants",
  "lease",
  "leases",
  "trustTier",
  "trust_tier",
  "armed",
  "armedState",
] as const;
