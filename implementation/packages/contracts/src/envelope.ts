import { z } from "zod";

/** Operational envelope: CAN DO != MAY DO. Authorization above the Host Interface. */
export const OperationalEnvelopeSchema = z.object({
  kind: z.literal("operational_envelope"),
  envelopeId: z.string().min(1),
  revision: z.number().int().nonnegative(),
  issuedAtMs: z.number().int().nonnegative(),
  mobility: z.object({
    maxSpeedMps: z.number().positive(),
    maxDistancePerCommandM: z.number().positive(),
    geofence: z.string().min(1),
  }),
  requirements: z.object({
    watchdogActive: z.boolean(),
    physicalEstopReachable: z.boolean(),
    operatorPresent: z.boolean(),
    batteryMinPercent: z.number().min(0).max(100),
  }),
});
export type OperationalEnvelope = z.infer<typeof OperationalEnvelopeSchema>;

/**
 * True only when EVERY dimension of `next` is at least as restrictive as
 * `prev`. This deliberately covers all three groups, not just the two mobility
 * numbers:
 *
 * - mobility bounds must not increase;
 * - the geofence identifier must be unchanged -- geofences are opaque strings
 *   here, so containment cannot be decided, and an unequal geofence is
 *   therefore never treated as a tightening (fail closed);
 * - no safety requirement may be relaxed: a boolean requirement must not go
 *   true -> false, and `batteryMinPercent` must not decrease.
 *
 * Ghost Harness v1 compared only `maxSpeedMps` and `maxDistancePerCommandM`,
 * so an envelope that narrowed speed while widening the geofence and switching
 * off the watchdog, the physical e-stop and operator presence was reported as
 * "tighter". See audit finding F4.
 */
export function envelopeIsTighterOrEqual(
  next: OperationalEnvelope,
  prev: OperationalEnvelope,
): boolean {
  const mobilityTighter =
    next.mobility.maxSpeedMps <= prev.mobility.maxSpeedMps &&
    next.mobility.maxDistancePerCommandM <= prev.mobility.maxDistancePerCommandM;

  // Opaque identifier: only an exact match can be shown not to widen the bound.
  const geofenceNotWidened = next.mobility.geofence === prev.mobility.geofence;

  const r = next.requirements;
  const p = prev.requirements;
  const requirementsNotRelaxed =
    (r.watchdogActive || !p.watchdogActive) &&
    (r.physicalEstopReachable || !p.physicalEstopReachable) &&
    (r.operatorPresent || !p.operatorPresent) &&
    r.batteryMinPercent >= p.batteryMinPercent;

  return mobilityTighter && geofenceNotWidened && requirementsNotRelaxed;
}
