import { describe, expect, it } from "vitest";
import { FakeClock } from "@ghost-harness/testkit";
import { InMemoryEventStore } from "@ghost-harness/event-store";
import { GhostCore } from "@ghost-harness/policy";
import { FORBIDDEN_EXPERIENCE_FIELDS } from "@ghost-harness/contracts";

/**
 * Required test #18: an experience export must exclude credentials,
 * grants, leases, trust tiers, and armed state -- both via the
 * declared `excludes` flags and by scanning the serialized manifest
 * for any forbidden field name.
 */
describe("experience export excludes secrets", () => {
  it("issuing a grant beforehand still produces a manifest with none of the forbidden fields", () => {
    const clock = new FakeClock(0);
    const core = new GhostCore({ eventStore: new InMemoryEventStore(), clock });
    core.issueGrant({
      subjectActorId: "operator-1",
      scopes: ["rover-1.move.translate"],
      resourceIds: ["rover-1"],
      ttlMs: 10_000,
      simulatorOnly: true,
    });
    core.recordSTR("rover-1", "grant.issued", "COMPLETED");

    const manifest = core.experienceExport("session-1");
    expect(manifest.excludes).toEqual({
      credentials: true,
      authorizationGrants: true,
      workLeases: true,
      controlLeases: true,
      trustTiers: true,
      armedState: true,
    });

    // The manifest has exactly the declared shape -- no extra field could
    // be smuggling a credential/grant/lease/trust/armed *value* in under
    // an unexpected key.
    expect(Object.keys(manifest).sort()).toEqual(
      ["contentHash", "eventIds", "excludes", "exportedAtMs", "kind", "manifestId", "sessionId", "transitionIds"].sort(),
    );

    // transitionIds/eventIds must only ever be opaque audit-trail id
    // strings (never nested objects that could carry secret data).
    for (const id of [...manifest.transitionIds, ...manifest.eventIds]) {
      expect(typeof id).toBe("string");
    }

    // Scan every part of the manifest EXCEPT the fixed `excludes` flags
    // object (whose own key names, e.g. "credentials"/"armedState", are
    // the declarative "this category is omitted" markers required by the
    // brief -- not leaked secret data) for any forbidden field name.
    const { excludes: _excludes, ...auditPortion } = manifest;
    const keys = collectKeys(JSON.parse(JSON.stringify(auditPortion)) as Record<string, unknown>);
    for (const forbidden of FORBIDDEN_EXPERIENCE_FIELDS) {
      expect(keys).not.toContain(forbidden);
    }
  });
});

function collectKeys(value: unknown, acc: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) collectKeys(v, acc);
  } else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      acc.push(k);
      collectKeys(v, acc);
    }
  }
  return acc;
}
