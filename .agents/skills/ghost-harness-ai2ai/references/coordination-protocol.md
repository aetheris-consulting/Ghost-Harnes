# Ghost AI2AI Coordination Protocol

Use this reference to implement or inspect the programmatic collaboration plane.

## Standards profile

Adopt [Agent2Agent (A2A) Protocol v1.0](https://a2a-protocol.org/v1.0.0/specification/) for the public agent-to-agent surface. This profile was last reviewed against that versioned specification on 2026-08-21; an implementation must pin an exact official SDK release in its lockfile and reverify wire behavior before release.

Use the protocol for:

- Agent Cards for capability and interface discovery;
- Tasks for stateful units of work;
- Messages for questions, instructions, status, and required input;
- Artifacts for durable outputs;
- streaming or push notification for updates when supported;
- official protocol task states and error behavior;
- authenticated HTTP+JSON/REST or JSON-RPC for the first local implementation.

Use the official TypeScript SDK (`@a2a-js/sdk`) instead of maintaining a private fork of the base protocol. Treat the A2A specification and its normative protobuf as the source of truth.

Preserve A2A v1.0 wire conventions exactly. In particular, use the SDK/protobuf `SCREAMING_SNAKE_CASE` enum values, distinguish streamed events by their JSON member (`statusUpdate` or `artifactUpdate`), and do not reintroduce the removed v0.3 `kind` discriminator or `final` flag. Translate between A2A wire values and Ghost ledger labels only at the boundary.

A2A does not define Ghost's work lease, collaboration presence, canonical-state digest, authority profile, fencing, or environmental coupling model. Carry those values in a versioned extension. Use this provisional extension identifier for the local MVP and replace it with a published HTTPS specification URI before third-party interoperability:

```text
urn:ghost-harness:extension:coordination:v1
```

## Separation from MCP and physical control

- A2A tells independent agents how to collaborate on tasks.
- MCP exposes a controlled set of Ghost tools and structured results to an agent.
- The Ghost command contract authorizes and bounds semantic resource actions.
- The trusted local-control contract enforces device/reflex behavior.

Do not tunnel raw device commands through A2A metadata or artifacts. An A2A agent may propose a semantic action, but Ghost must translate it into a new command request and independently apply identity, authority, Zero Gate, envelope, lease, health, freshness, expiry, interlock, and reflex checks.

## Common durable event envelope

```yaml
schema_version: ghost.collab.event.v1
event_id: uuidv7
event_type: task.progress
collaboration_id: opaque-id
task_id: a2a-server-generated-id
attempt_id: opaque-id
correlation_id: opaque-id
causation_id: prior-event-id
producer_sequence: 42
producer:
  agent_instance_id: actor-id
  logical_role: builder
  provider_id: provider-example
  model_id: provider-declared-model
  adapter_id: browser-bridge
  adapter_version: 0.1.0
  account_ref: opaque-pseudonym
lease:
  lease_id: lease-id
  generation: 3
  fencing_token: 17
base_state_version: 108
idempotency_key: scoped-key
source_observed_at: optional-untrusted-wall-time
core_received_at: coordinator-stamped-wall-time
payload_hash: sha256-digest
payload: {}
provenance:
  skill_hash: sha256-digest
  architecture_spec_hash: sha256-digest
  input_artifacts: []
  toolchain_versions: {}
authenticated_binding_ref: channel-auth-reference
```

The append-only ledger is the authoritative coordinator history, but claims inside event payloads may still be false, incomplete, or unverified. Canonical snapshots are deterministic reducer outputs. Never place credentials, reusable grants, hidden reasoning, or unnecessary account identifiers in an event.

## Collaboration charter

```yaml
schema_version: ghost.ai2ai.charter.v1
collaboration_id: opaque-id
objective: bounded user-approved outcome
coordinator_actor_id: actor-id
canonical_sources:
  - artifact_id: architecture-v1
    sha256: hex-digest
roles:
  - actor_id: worker-id
    role: builder
authority_profile:
  may_read: [named-artifact]
  may_propose: [named-artifact]
  may_write_external: false
  may_merge: false
  may_actuate: false
data_policy:
  allowed: [redacted-architecture, source-code]
  prohibited: [credentials, raw-private-sensor-data]
completion:
  deliverables: [repository-archive, test-report]
  acceptance_tests: [test-id]
  reviewer_required: true
```

The charter is coordinator-owned and append-only/versioned. A revision invalidates incompatible leases.

## Work lease and fencing

```yaml
schema_version: ghost.ai2ai.work-lease.v1
lease_id: opaque-id
lease_generation: 1
fencing_token: 17
a2a_task_id: server-generated-task-id
attempt_id: attempt-id
holder_actor_id: worker-id
scope:
  artifacts: [packages/contracts, packages/ai2ai]
  operations: [read, propose]
issued_at: 2026-01-01T00:00:00Z
renew_by: 2026-01-01T00:05:00Z
hard_expires_at: 2026-01-01T01:00:00Z
last_progress_evidence_ref: event-id
canonical_state_digest: sha256-digest
status: ACTIVE
```

`renew_by` is the next evidence deadline. Valid progress may advance it, but never past `hard_expires_at`, the single absolute and non-extendable ceiling for this attempt. Lease acceptance requires authenticated actor binding, current charter revision, non-overlapping scope, and supported cadence profile. Convert bounded TTLs to local monotonic deadlines. Wall-clock timestamps are audit fields, not the sole expiry clock.

Every mutation carries the fencing token. Once a lease expires or is revoked, a late worker cannot commit even if it later returns a plausible result.

Lease expiry:

1. marks the attempt stale and fences further writes;
2. prevents automatic artifact adoption under the expired generation;
3. releases or quarantines its scope according to the charter;
4. interrupts/reviews the A2A task or reissues it as a new attempt;
5. preserves late outputs as orphaned evidence;
6. never causes, renews, or substitutes for physical control.

## Adapter presence

```yaml
schema_version: ghost.ai2ai.presence.v1
agent_instance_id: actor-id
adapter_sequence: 91
status: BUSY
last_core_event_seen: 500
active_task_id: task-id
active_lease_id: lease-id
invocation_state: WAITING_PROVIDER
provider_request_ref: opaque
adapter_health: HEALTHY
requested_ttl_ms: bounded-profile-value
```

Presence proves adapter/channel liveness only. It does not prove useful progress and cannot renew a work lease indefinitely. Presence is emitted by infrastructure, not by asking an LLM to ping on a timer.

## Progress and checkpoint

```yaml
schema_version: ghost.ai2ai.progress.v1
task_id: task-id
attempt_id: attempt-id
lease_id: lease-id
lease_generation: 1
fencing_token: 17
producer_sequence: 18
base_state_version: 108
canonical_state_digest: sha256-digest
milestone_id: tests-written
state: IN_PROGRESS
completed_acceptance_checks: []
evidence_refs:
  - artifact_id: test-results
    sha256: digest
blockers: []
next_step: implement-reducer
sent_at: 2026-01-01T00:00:00Z
ttl_ms: bounded-profile-value
idempotency_key: scoped-key
```

An accepted progress event may renew its matching work lease only within the hard and maximum expiry. Reject unknown tasks, wrong attempts/generations/tokens, non-monotonic sequences, stale TTLs, invalid authentication, incompatible state digests, malformed fields, and unverifiable claimed milestones. Prefer named milestones and evidence over invented percentages.

## Canonical state proposal

```yaml
schema_version: ghost.ai2ai.state-patch.v1
base_state_version: 108
precondition_hash: sha256-digest
operations: []
supporting_artifact_refs: []
decision_refs: []
```

The coordinator applies compare-and-swap. A stale base returns `STATE_CONFLICT`; the agent rereads and rebases. Models never write canonical state directly.

## Artifact, review, and handoff

```yaml
schema_version: ghost.ai2ai.artifact.v1
artifact_id: artifact-id
sha256: digest
media_type: application/zip
storage_ref: content-addressed-reference
task_id: task-id
attempt_id: attempt-id
parent_artifact_hashes: []
generated_by: actor-id
validation_evidence_refs: []
status: PROPOSED
```

```yaml
schema_version: ghost.ai2ai.review.v1
review_id: review-id
subject_artifact_id: artifact-id
subject_sha256: digest
specification_hash: digest
reviewer_actor_id: reviewer-id
checks: []
findings: []
verdict: ACCEPT
```

Review verdicts are `ACCEPT`, `REWORK`, `REJECT`, or `INDETERMINATE`. Handoff is complete only after the recipient or coordinator acknowledges the artifact hashes, evidence, assumptions, risks, next action, and release of the source lease.

## Durable event types

Store at least:

- `COLLABORATION_CREATED`, `AGENT_DISCOVERED`;
- `TASK_SUBMITTED`, `TASK_CANCELED`, and A2A state updates;
- `LEASE_GRANTED`, `LEASE_RENEWED`, `LEASE_EXPIRED`, `LEASE_RELEASED`;
- `STATE_DIVERGENCE_DETECTED`, `STATE_RESYNCHRONIZED`;
- `PROGRESS_REPORTED`, `INPUT_REQUESTED`, `AUTH_REQUIRED`;
- `ARTIFACT_PROPOSED`, `ARTIFACT_VERIFIED`, `ARTIFACT_REJECTED`;
- `REVIEW_REQUESTED`, `DECISION_RECORDED`;
- `TASK_COMPLETED`, `TASK_FAILED`, `TASK_REJECTED`.

These are Ghost ledger event labels, not A2A wire enum values. Each event includes schema version, event ID, collaboration/task/attempt IDs, actor, sequence, wall-clock receipt time, local monotonic ordering, causation/correlation reference, payload digest, and previous-event digest. A bare hash chain provides internal consistency checking, not authentication or independent tamper evidence. Tamper evidence requires protected checkpoints, signatures, or storage outside the attacker's rewrite control.

## Delivery and retry semantics

- Treat delivery as at-least-once; deduplicate idempotently.
- Scope idempotency keys by producer, task, attempt, and operation.
- Same key plus same payload hash returns the original receipt.
- Same key plus a different hash returns `IDEMPOTENCY_CONFLICT`.
- Duplicate or reordered presence/progress never extends a lease.
- Retry transient transport/provider failures with bounded backoff and jitter; honor `Retry-After`.
- Do not blindly retry policy, schema, authorization, state-conflict, or review failures.
- Provider fallback creates a new attempt and provenance record; it inherits no identity, trust, or lease.
- Non-idempotent external side effects require status lookup or prepare/commit, never blind repetition.

## Model-facing collaboration tools

Keep timer renewal in infrastructure. A useful MCP surface for models is:

- `collab_state_read`;
- `collab_task_list` and `collab_task_claim`;
- `collab_progress_publish` and `collab_checkpoint_publish`;
- `collab_artifact_submit`;
- `collab_review_submit`;
- `collab_handoff_submit`;
- `collab_pattern_observe`;
- `collab_events_read`.

None of these tools grants resource authority or emits a Host/reflex heartbeat.

## Security and privacy

- Authenticate the transport and authorize every task/lease operation.
- Keep provider API keys in adapter-specific secret storage.
- Use opaque actor/account references in Core state.
- Validate declared media type, size, filename, content hash, and archive paths before accepting artifacts.
- Do not automatically execute returned code, scripts, binaries, firmware, or macros.
- Redact prompts and source packages before external transfer.
- Record which provider/account received which artifact and the applicable retention policy.

