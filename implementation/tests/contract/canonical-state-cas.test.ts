import { describe, expect, it } from "vitest";
import { CanonicalStateStore, StalePatchError } from "@ghost-harness/ai2ai-coordinator";
import type { CanonicalStatePatch } from "@ghost-harness/contracts";

/**
 * Required test #6: a canonical-state patch whose baseStateVersion no
 * longer matches current is rejected (compare-and-swap), but can be
 * rebased onto the current version and reapplied successfully.
 */
describe("canonical state compare-and-swap", () => {
  it("rejects a stale patch and accepts it once rebased", () => {
    const store = new CanonicalStateStore();

    const firstPatch: CanonicalStatePatch = {
      kind: "canonical_state_patch",
      patchId: "patch-1",
      streamId: "stream-1",
      baseStateVersion: 0,
      fencingToken: 1,
      operations: [{ op: "set", path: "x", value: 1 }],
    };
    const applied = store.apply(firstPatch);
    expect(applied.version).toBe(1);

    const stalePatch: CanonicalStatePatch = {
      kind: "canonical_state_patch",
      patchId: "patch-2",
      streamId: "stream-1",
      baseStateVersion: 0, // stale: current version is now 1
      fencingToken: 2,
      operations: [{ op: "set", path: "y", value: 2 }],
    };
    expect(() => store.apply(stalePatch)).toThrow(StalePatchError);
    expect(store.getVersion()).toBe(1); // rejection must not mutate state

    const rebased = store.rebase(stalePatch);
    expect(rebased.baseStateVersion).toBe(1);
    const reapplied = store.apply(rebased);
    expect(reapplied.version).toBe(2);
    expect(reapplied.state["y"]).toBe(2);
  });
});
