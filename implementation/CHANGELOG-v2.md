# Ghost Harness — Version 2

Version 2 is Version 1 with the code-level findings from the Phase 1 security
and accuracy audit fixed, plus regression tests that fail if any of them is
reintroduced.

**Status: still simulator-only.** Nothing here authorizes live-device
operation, and the readiness boundary in `docs/status.md` is unchanged.

## Verification

| Check | v1 | v2 |
|---|---|---|
| Typecheck (16 projects, `strict` + `noUncheckedIndexedAccess`) | clean | clean |
| Test files / tests | 18 / 26 | 19 / 42 |
| End-to-end CLI demo (7 steps, 2 OS processes) | passes | passes |
| v1 adversarial probes for F2 / F3 / F4 | pass (bug present) | **fail (bug fixed)** |

The last row is the load-bearing one. The probes written during the audit
assert the *broken* behaviour; they now fail against v2, which is what
demonstrates the fixes actually landed rather than merely being described.

## Fixed

### F2 — authorization is now revalidated at dispatch (High)

`SECURITY.md` states "authorization must be revalidated at dispatch". In v1 it
was not: `GhostCore.dispatch()` checked only that the queued command's status
was still `QUEUED`, so an approval recorded at `submitCommand()` time survived
grant revocation, grant expiry, resource degradation and command expiry.

- Added `GhostCore.evaluateAuthorization()`, holding every state- and
  time-dependent check (expiry, live grant, fencing token, resource readiness,
  envelope revision and bounds). It deliberately excludes the monotonic
  sequence check, which is a submit-time concern only.
- `dispatch()` now re-runs that evaluation against the current clock and
  current state. On failure it marks the queued command `REJECTED`, records a
  `command.dispatch_revalidation` STR, and returns `null` without incrementing
  `hostDispatchCount`.
- `EnvelopeManager` queue entries now carry the submitting `actorId`, so the
  grant can be re-resolved for the right principal at dispatch time.
  `enqueue()` takes a second argument — the one breaking API change in v2.

### F3 — a cached ALLOW is no longer replayable after revocation (Moderate)

The decision cache was keyed on the caller-supplied `idempotencyKey` alone and
returned verbatim on a duplicate, so replaying a command after its grant was
revoked returned the stale `allow: true`.

- The cache key is now scoped to the stream (`${streamId}:${idempotencyKey}`).
- A cached **ALLOW** is re-evaluated before being served again; if it is no
  longer authorized the replay is denied with current reasons and a
  `command.replay_revalidation` STR. A cached **DENY** is returned unchanged.
- Idempotency is preserved for the stable case: replaying a still-authorized
  command returns the same `decisionId` and dispatches nothing.

### F4 — `envelopeIsTighterOrEqual` now covers every envelope dimension (Moderate)

v1 compared only `maxSpeedMps` and `maxDistancePerCommandM`, so an envelope
that narrowed speed while widening the geofence and switching off
`watchdogActive`, `physicalEstopReachable` and `operatorPresent` was reported
as a tightening.

- The predicate now also requires an unchanged `geofence` (opaque identifiers
  cannot be tested for containment, so anything but equality fails closed) and
  that no requirement is relaxed — no boolean may go `true -> false`, and
  `batteryMinPercent` may not decrease.
- `EnvelopeManager.setEnvelope()` had a dead branch where both arms called
  `revalidateQueueFor`. Revalidation is now unconditional, and the
  tightening verdict is recorded as an audit signal only
  (`wasLastRevisionTightening()`) so it can never gate the revalidation.

### F8 (partial) — `ws` bumped 8.18.0 → 8.21.0

`ws` is the live Core↔Host transport. 8.18.0 carried a high-severity
memory-exhaustion DoS (CVE-2026-48779) and an uninitialized-memory disclosure
(CVE-2026-45736); both are fixed in 8.21.0. Remaining advisories are in dev
tooling (`vitest`, `vite`, `esbuild`) or transitive under `express`.

## Added

- `tests/regression/audit-findings.test.ts` — 16 tests covering F2, F3 and F4,
  including the exact v1 bypass cases, plus guards that the normal
  authorize-then-dispatch path and idempotency semantics still work.

## Knowingly NOT fixed in v2

These were outside the agreed scope for this pass. They are unchanged from v1
and each remains accurate as described in the audit.

| ID | Issue | Why deferred |
|---|---|---|
| F1 | The Host Agent enforces nothing — any local WebSocket client can execute a command with a fabricated grant | Disclosed in the threat model's non-goals. Needs a shared-secret handshake; that is a design change, not a patch. **Must close before any hardware work.** |
| F5 | Only `params.speedMps` and `params.distanceM` are bounded; `degrees`, `targetX`/`targetY` etc. pass unchecked | Disclosed in assumption #3. Note `sim-rover`'s `move.rotate` reads `params.degrees`, so a shipped capability has an unbounded primary argument. |
| F6 | `previousEventHash` is a per-link digest, not a cumulative chain — tampering with one event requires forging exactly one hash | Fixing it changes event-hash semantics and invalidates existing stored logs. |
| F7 | Commands are appended to the event store before authorization runs | Disclosed — "no rate limiting anywhere" is an explicit non-goal. |

### Documentation corrections still outstanding

The audit found three places where prose overstates what the code does. The
code in v2 now *matches* the claim in one case (F2), but these three still need
editing:

1. `docs/threat-model/threat-model.md`, trust-boundary table — "Only
   `bounded_command` (post-policy-approval)" describes caller discipline, not
   an enforced property of the boundary (F1).
2. `docs/threat-model/threat-model.md`, asset #3 — "hash-chained event log"
   overstates the linking scheme (F6).
3. `docs/architecture/assumptions-and-contradictions.md`, assumption #3 — the
   phrase "presence check on `batteryMinPercent` / `operatorPresent` /
   `watchdogActive` / `physicalEstopReachable`" reads as though those four are
   enforced. They are schema-required fields only; nothing validates them (F5).

## Upgrading from v1

One breaking internal API change:

```ts
// v1
envelopeManager.enqueue(command);

// v2 — the submitting actor is retained for dispatch-time revalidation
envelopeManager.enqueue(command, actorId);
```

Callers going through `GhostCore.submitCommand()` are unaffected.

Behavioural change to be aware of: `dispatch()` can now return `null` for a
command that `submitCommand()` previously approved. That is the fix working —
callers must treat a `null` dispatch as a normal, expected outcome rather than
an error.
