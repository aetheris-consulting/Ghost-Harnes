import { z } from "zod";

/**
 * Identity & session contracts.
 *
 * An "opaque external principal" is any account/agent/adapter identity that
 * Ghost Core treats as an untrusted, versioned reference -- never a raw
 * credential. A "Ghost actor" is the internal identity Ghost Core assigns
 * once a principal has been admitted into a session. A "session role"
 * scopes what an actor is permitted to request. An "authorization grant"
 * is the signed, expiring, revocable, ledger-anchored authority artifact
 * described in the architecture (Ghost Harness Architecture v0.2, S8.1).
 */

export const OpaqueExternalPrincipalSchema = z.object({
  kind: z.literal("opaque_external_principal"),
  principalId: z.string().min(1),
  /** e.g. "provider-fake-a", "provider-fake-b", "operator" -- never a raw credential. */
  issuer: z.string().min(1),
  /** Opaque reference the issuer understands; Ghost Core never interprets it. */
  externalRef: z.string().min(1),
  displayName: z.string().optional(),
});
export type OpaqueExternalPrincipal = z.infer<typeof OpaqueExternalPrincipalSchema>;

export const SessionRoleSchema = z.enum([
  "OPERATOR",
  "AI_COLLABORATOR",
  "AI_REVIEWER",
  "SIMULATOR_TEST_HARNESS",
  "OBSERVER",
]);
export type SessionRole = z.infer<typeof SessionRoleSchema>;

export const GhostActorSchema = z.object({
  kind: z.literal("ghost_actor"),
  actorId: z.string().min(1),
  principal: OpaqueExternalPrincipalSchema,
  role: SessionRoleSchema,
  sessionId: z.string().min(1),
  admittedAtMs: z.number().int().nonnegative(),
});
export type GhostActor = z.infer<typeof GhostActorSchema>;

export const AuthorizationGrantSchema = z.object({
  kind: z.literal("authorization_grant"),
  grantId: z.string().min(1),
  subjectActorId: z.string().min(1),
  /** Capability ids this grant authorizes, e.g. "move.translate". */
  scopes: z.array(z.string().min(1)).min(1),
  resourceIds: z.array(z.string().min(1)).min(1),
  issuedAtMs: z.number().int().nonnegative(),
  expiresAtMs: z.number().int().nonnegative(),
  /** Simulator-only grants must be explicit, test-only, non-portable, short-lived. */
  simulatorOnly: z.boolean(),
  nonPortable: z.boolean(),
  revoked: z.boolean().default(false),
  revokedAtMs: z.number().int().nonnegative().optional(),
  /** Fencing token bound at issuance time so a stale grant can never race a newer one. */
  fencingToken: z.number().int().nonnegative(),
})
  .refine((g) => g.expiresAtMs > g.issuedAtMs, {
    message: "authorization_grant.expiresAtMs must be after issuedAtMs",
  })
  .refine((g) => !g.simulatorOnly || g.nonPortable, {
    message: "simulator-only grants must be non-portable",
  });
export type AuthorizationGrant = z.infer<typeof AuthorizationGrantSchema>;

export function isGrantLive(grant: AuthorizationGrant, nowMs: number): boolean {
  return !grant.revoked && grant.issuedAtMs <= nowMs && nowMs < grant.expiresAtMs;
}
