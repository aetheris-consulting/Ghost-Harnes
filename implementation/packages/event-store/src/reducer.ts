import { hashPayload, type EventEnvelope } from "@ghost-harness/contracts";

/**
 * Deterministic canonical-state reducer. Intentionally does NOT model
 * authorization grants, AI work leases, Host control leases, or armed
 * state -- those are runtime-ephemeral (see docs/adr/ADR-0004). Replaying
 * the same event log always yields the same canonicalStateHash, which is
 * what required test #7 asserts.
 */
export interface CanonicalState {
  streamVersions: Record<string, number>;
  eventCount: number;
  strCount: number;
  resourceStates: Record<string, string>;
  envelopeRevisions: Record<string, number>;
  lastEventId: string | null;
}

export function emptyCanonicalState(): CanonicalState {
  return {
    streamVersions: {},
    eventCount: 0,
    strCount: 0,
    resourceStates: {},
    envelopeRevisions: {},
    lastEventId: null,
  };
}

export function reduce(state: CanonicalState, event: EventEnvelope): CanonicalState {
  const next: CanonicalState = {
    streamVersions: { ...state.streamVersions },
    eventCount: state.eventCount + 1,
    strCount: state.strCount,
    resourceStates: { ...state.resourceStates },
    envelopeRevisions: { ...state.envelopeRevisions },
    lastEventId: event.eventId,
  };
  next.streamVersions[event.streamId] = (state.streamVersions[event.streamId] ?? 0) + 1;

  switch (event.type) {
    case "str.recorded": {
      next.strCount += 1;
      break;
    }
    case "resource.state_changed": {
      const resourceId = String(event.payload["resourceId"]);
      const to = String(event.payload["to"]);
      next.resourceStates[resourceId] = to;
      break;
    }
    case "envelope.revised": {
      const envelopeId = String(event.payload["envelopeId"]);
      const revision = Number(event.payload["revision"]);
      next.envelopeRevisions[envelopeId] = revision;
      break;
    }
    default:
      break;
  }
  return next;
}

export function replay(events: EventEnvelope[]): CanonicalState {
  return events.reduce(reduce, emptyCanonicalState());
}

export function canonicalStateHash(state: CanonicalState): string {
  return hashPayload(state);
}
