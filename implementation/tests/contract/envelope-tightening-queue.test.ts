import { describe, expect, it } from "vitest";
import { EnvelopeManager } from "@ghost-harness/policy";
import type { BoundedCommandRequest, OperationalEnvelope } from "@ghost-harness/contracts";

function envelope(revision: number, maxDistancePerCommandM: number): OperationalEnvelope {
  return {
    kind: "operational_envelope",
    envelopeId: "env-1",
    revision,
    issuedAtMs: 0,
    mobility: { maxSpeedMps: 2, maxDistancePerCommandM, geofence: "sim-arena-1" },
    requirements: { watchdogActive: true, physicalEstopReachable: true, operatorPresent: true, batteryMinPercent: 20 },
  };
}

function command(commandId: string, distanceM: number): BoundedCommandRequest {
  return {
    kind: "bounded_command_request",
    commandId,
    idempotencyKey: `idem-${commandId}`,
    protocolVersion: "1.0",
    sessionId: "sess-1",
    grantId: "grant-1",
    fencingToken: 1,
    capabilityId: "rover-1.move.translate",
    resourceId: "rover-1",
    envelopeRevision: 1,
    sequence: 1,
    issuedAtMs: 0,
    expiresAtMs: 10_000,
    params: { distanceM },
  };
}

/**
 * Required test #13: tightening the operational envelope re-validates
 * every still-queued command -- ones that no longer fit are
 * INVALIDATED, ones that still fit are rebound to the new revision.
 */
describe("envelope tightening invalidates/revalidates the queue", () => {
  it("a tighter envelope invalidates over-limit commands and rebinds the rest", () => {
    const envelopes = new EnvelopeManager();
    envelopes.setEnvelope("rover-1", envelope(1, 5));

    envelopes.enqueue(command("cmd-small", 2), "operator-1"); // fits both revisions
    envelopes.enqueue(command("cmd-large", 4), "operator-1"); // fits rev 1, not the tightened rev 2

    envelopes.setEnvelope("rover-1", envelope(2, 3)); // tighten maxDistancePerCommandM 5 -> 3

    const small = envelopes.get("cmd-small");
    const large = envelopes.get("cmd-large");
    expect(small?.status).toBe("QUEUED");
    expect(small?.command.envelopeRevision).toBe(2);
    expect(large?.status).toBe("INVALIDATED");
  });
});
