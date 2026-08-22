/**
 * Deterministic fault-injection helpers for the simulated Host link:
 * loss, delay, replay, malformed payload, staleness, and detach.
 * Every helper is pure / seeded so test runs are reproducible.
 */

export type FaultKind = "LOSS" | "DELAY" | "REPLAY" | "MALFORMED" | "STALE" | "DETACH";

export interface FaultPlan {
  kind: FaultKind;
  atSequence: number;
  delayMs?: number;
}

/** Applies a deterministic fault plan to a sequence of outbound messages. */
export function applyFaultPlan<T extends { sequence: number }>(
  messages: T[],
  plan: FaultPlan,
): T[] {
  switch (plan.kind) {
    case "LOSS":
      return messages.filter((m) => m.sequence !== plan.atSequence);
    case "REPLAY": {
      const target = messages.find((m) => m.sequence === plan.atSequence);
      return target ? [...messages, { ...target }] : messages;
    }
    case "DETACH":
      return messages.filter((m) => m.sequence < plan.atSequence);
    case "DELAY":
    case "MALFORMED":
    case "STALE":
    default:
      return messages;
  }
}

export function makeMalformed(valid: Record<string, unknown>): Record<string, unknown> {
  const corrupted = { ...valid };
  delete corrupted["kind"];
  corrupted["__malformed__"] = true;
  return corrupted;
}
