# External AI Handoff and Review

Use this workflow when delegating architecture, coding, testing, or review to an independent external model or provider.

## Handoff package

Provide the minimum sufficient package:

1. **System card** — product definition, trust boundaries, current readiness, and non-goals.
2. **Architecture** — component boundaries, interfaces, data flow, provider/account separation, and safety layering.
3. **Task card** — exact requested slice, owned paths/artifacts, exclusions, and completion condition.
4. **Contract bundle** — schemas, protocol versions, state machines, and failure semantics.
5. **Acceptance matrix** — deterministic success and failure tests.
6. **Source ledger** — source identities and hashes, contradictions, and decisions already resolved.
7. **Data policy** — what may be uploaded, retained, quoted, or returned.

Do not upload raw credentials, personal identifiers, unnecessary conversations, hidden system prompts, reusable authority, or raw private sensor data. Summarize and redact source material when full text is unnecessary.

## Coding instruction

Ask the builder to:

- restate assumptions and identify contract contradictions before coding;
- implement only the named phase;
- keep provider, A2A, MCP, account/auth, Core, Host, simulator, and reflex concerns in separate modules;
- pin or record dependency versions and use official SDKs where specified;
- include setup commands, deterministic tests, and a machine-readable test report;
- return a source archive or complete patch, file manifest, hashes, and known limitations;
- avoid live credentials, external deployment, physical-device code, or energized hardware;
- label placeholders and simulator timing values explicitly;
- stop and request input if a missing decision would change a safety or public interface contract.

## Browser-mediated collaboration

When no programmatic A2A endpoint is available, the coordinator acts as a bridge:

```text
canonical local artifacts
  -> redacted upload + bounded prompt
  -> external model task
  -> returned artifact/download
  -> local quarantine
  -> hash and inspect
  -> install dependencies only when authorized
  -> test and independent review
  -> accept/reject decision
```

The external chat's apparent completion is not the Ghost task completion event. Completion occurs only after the returned artifact is captured and verified against the acceptance matrix.

Browser polling is not a provider heartbeat. Without a continuously running authenticated adapter, record only the coordinator's observed request/page state and enforce an absolute attempt deadline. A reopened or reconnected browser task must be matched to the expected task, attempt, source hashes, and canonical-state digest before its artifact is eligible for review.

## Review matrix

| Area | Required evidence |
|---|---|
| Scope | Only requested phase/files changed |
| Contracts | Schemas and state transitions conform |
| Layering | No provider/device types leak into Core |
| Liveness | Invalid traffic does not renew presence, work, Host, or reflex leases |
| Concurrency | Fencing rejects late workers; exclusive scopes are locked |
| State | Durable events survive restart and replay to the same state hash |
| Security | No secrets; authenticated boundaries; validated artifacts |
| Safety | AI2AI traffic cannot reach the Host/reflex watchdog |
| Tests | Happy path plus expiry, replay, divergence, cancellation, and recovery |
| Claims | No unsupported `safe`, `proven`, `production-ready`, or `implemented` status |

## Decision record

```yaml
schema_version: ghost.ai2ai.review.v1
review_id: opaque-id
task_id: a2a-task-id
attempt_id: attempt-id
artifact_id: artifact-id
artifact_sha256: hex-digest
reviewer_actor_id: reviewer-id
independence: independent-provider-or-deterministic-gate
decision: ACCEPT | REWORK | REJECT | INDETERMINATE
contract_checks: []
tests: []
findings: []
recorded_at: 2026-01-01T00:00:00Z
```

If `REWORK` requires changes, produce a new derived artifact and hash for a fresh review. Never silently edit an accepted artifact while retaining its old identity.

