import { z } from "zod";

/** Core-Host control lease: identity, sequence space, timer, failure handler. */
export const ControlLeaseSchema = z.object({
  kind: z.literal("control_lease"),
  leaseId: z.string().min(1),
  hostId: z.string().min(1),
  coreIdentity: z.string().min(1),
  sequence: z.number().int().nonnegative(),
  issuedAtMs: z.number().int().nonnegative(),
  expiresAtMs: z.number().int().nonnegative(),
  livenessIntervalMs: z.number().int().positive(),
});
export type ControlLease = z.infer<typeof ControlLeaseSchema>;

/** Core-Host liveness signal (distinct from AI2AI presence -- different trust plane). */
export const CoreHostLivenessSchema = z.object({
  kind: z.literal("core_host_liveness"),
  leaseId: z.string().min(1),
  sequence: z.number().int().nonnegative(),
  sentAtMs: z.number().int().nonnegative(),
});
export type CoreHostLiveness = z.infer<typeof CoreHostLivenessSchema>;

/** Host-reflex heartbeat -- the dead-man signal the reflex watchdog consumes. */
export const HostReflexHeartbeatSchema = z.object({
  kind: z.literal("host_reflex_heartbeat"),
  hostId: z.string().min(1),
  sequence: z.number().int().nonnegative(),
  sentAtMs: z.number().int().nonnegative(),
  leaseId: z.string().min(1),
});
export type HostReflexHeartbeat = z.infer<typeof HostReflexHeartbeatSchema>;

export const ReflexSafeStateSchema = z.enum(["SAFE", "ARMED", "MOVING", "ESTOP_LATCHED"]);
export type ReflexSafeState = z.infer<typeof ReflexSafeStateSchema>;
