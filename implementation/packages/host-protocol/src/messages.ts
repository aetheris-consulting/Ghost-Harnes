import { z } from "zod";
import {
  AckResultSchema,
  BoundedCommandRequestSchema,
  ControlLeaseSchema,
  CoreHostLivenessSchema,
  EnrollmentRecordSchema,
  FaultRecordSchema,
  HostDescriptorSchema,
  HostReflexHeartbeatSchema,
  ResourceDescriptorSchema,
} from "@ghost-harness/contracts";

/**
 * Framing for the two loopback WebSocket protocols described in the
 * architecture: Core<->Host (control lease + liveness + bounded
 * commands + acks/faults) and Host<->reflex (heartbeat only, host-local
 * -- modeled here as the same wire shape for testability since Phase 1
 * runs the reflex controller in-process inside the Host Agent).
 */
export const CoreHostMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("control_lease_offer"), payload: ControlLeaseSchema }),
  z.object({ type: z.literal("control_lease_liveness"), payload: CoreHostLivenessSchema }),
  z.object({ type: z.literal("host_descriptor"), payload: HostDescriptorSchema }),
  z.object({ type: z.literal("resource_descriptor"), payload: ResourceDescriptorSchema }),
  z.object({ type: z.literal("enrollment_record"), payload: EnrollmentRecordSchema }),
  z.object({ type: z.literal("bounded_command"), payload: BoundedCommandRequestSchema }),
  z.object({ type: z.literal("ack_result"), payload: AckResultSchema }),
  z.object({ type: z.literal("fault_record"), payload: FaultRecordSchema }),
]);
export type CoreHostMessage = z.infer<typeof CoreHostMessageSchema>;

export const HostReflexMessageSchema = z.object({
  type: z.literal("reflex_heartbeat"),
  payload: HostReflexHeartbeatSchema,
});
export type HostReflexMessage = z.infer<typeof HostReflexMessageSchema>;
