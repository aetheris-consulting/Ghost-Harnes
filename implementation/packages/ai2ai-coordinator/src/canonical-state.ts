import type { CanonicalStatePatch } from "@ghost-harness/contracts";

export class StalePatchError extends Error {
  constructor(public readonly expected: number, public readonly actual: number) {
    super(`stale canonical-state patch: baseStateVersion=${expected}, current=${actual}`);
    this.name = "StalePatchError";
  }
}

/**
 * Compare-and-swap canonical-state store for AI2AI-produced state
 * patches. A patch whose baseStateVersion no longer matches current is
 * rejected (required test #6) but can be rebased by resubmitting with
 * the current version.
 */
export class CanonicalStateStore {
  private state: Record<string, unknown> = {};
  private version = 0;

  getVersion(): number {
    return this.version;
  }

  getState(): Record<string, unknown> {
    return { ...this.state };
  }

  apply(patch: CanonicalStatePatch): { version: number; state: Record<string, unknown> } {
    if (patch.baseStateVersion !== this.version) {
      throw new StalePatchError(patch.baseStateVersion, this.version);
    }
    const next = { ...this.state };
    for (const op of patch.operations) {
      if (op.op === "delete") {
        delete next[op.path];
      } else if (op.op === "set") {
        next[op.path] = op.value;
      } else if (op.op === "merge") {
        const existing = next[op.path];
        next[op.path] =
          typeof existing === "object" && existing !== null && typeof op.value === "object"
            ? { ...(existing as object), ...(op.value as object) }
            : op.value;
      }
    }
    this.state = next;
    this.version += 1;
    return { version: this.version, state: this.getState() };
  }

  /** Rebase a stale patch onto the current version, preserving its operations. */
  rebase(patch: CanonicalStatePatch): CanonicalStatePatch {
    return { ...patch, baseStateVersion: this.version };
  }
}
