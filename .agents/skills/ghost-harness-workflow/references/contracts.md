# Contracts and Schemas

Define contracts in machine-readable, versioned schemas in the target repository. The field sets below are minimum semantic requirements, not a required serialization format.

## Host and Enrollment Descriptor

```yaml
schema_version: ghost.host.v1
host_id: host-example
instance_generation: 3
host_class: simulated-edge-host
agent:
  id: ghost-host-sim
  version: 1.0.0
clock:
  source: local_monotonic_plus_wall_clock
  declared_max_skew_ms: SIMULATOR_PROFILE_VALUE
transports: [in_process]
claims:
  - claim_id: claim-camera-1
    resource_class: vision.rgb
    claimed_capabilities: [sense.observe]
enrollment_ref: enrollment-example-3
heartbeat_policy:
  expected_interval_ms: SIMULATOR_PROFILE_VALUE
  lease_ttl_ms: SIMULATOR_PROFILE_VALUE
provenance:
  adapter_id: simulated-host
  adapter_version: 1.0.0
```

Discovery claims are untrusted input, not grants. Preserve the distinction among:

- **claim** — what a host or adapter says exists;
- **verification result** — what a bounded probe independently observed, including method, evidence reference, observed limits, and pass/fail/indeterminate status;
- **enrollment** — the accepted host/resource identity and trust tier for one generation;
- **grant** — the capabilities and bounds policy currently permits.

An enrollment artifact includes enrollment ID and generation, subject host/resource, claims, verification-result references, granted capabilities, trust tier, issuer, activation/expiry, and revocation channel. Re-enrollment is required after identity replacement, trust revocation, or another policy-defined material change.

## Heartbeat Lease and Resource Event

```yaml
schema_version: ghost.heartbeat.v1
lease_id: lease-example
enrollment_ref: enrollment-example-3
session_id: session-example
sequence: 91
issued_at: 2026-01-01T00:00:00Z
ttl_ms: SIMULATOR_PROFILE_VALUE
authenticated_binding_ref: channel-or-message-auth-reference
```

On acceptance, convert the bounded TTL to a local monotonic deadline. A heartbeat must be authenticated, current, correctly sequenced, and bound to the active enrollment generation. Malformed, replayed, unknown, or rejected traffic does not extend the lease.

```yaml
schema_version: ghost.resource-event.v1
event_id: event-example
resource_id: resource-example
enrollment_generation: 3
previous_state: GRANTED
next_state: REVOKED
event_type: authority_revoked
observed_at: 2026-01-01T00:00:00Z
monotonic_sequence: 92
reason: policy_change
evidence_ref: event-evidence-example
```

Degradation, suspension, revocation, and detach events may take effect immediately. They invalidate affected queued commands and force capability graph and operational-envelope recomputation.

## Resource Descriptor

```yaml
schema_version: ghost.resource.v1
resource_id: resource-example
host_id: host-example
class: vision.rgb
lifecycle_state: GRANTED
connection:
  locality: local
  transport: simulated
capabilities:
  - name: sense.observe
    contract_version: ghost.capability.v1
limits: {}
policy: {}
health:
  observed_at: 2026-01-01T00:00:00Z
  monotonic_sequence: 42
  age_ms: 25
  freshness: FRESH
provenance:
  adapter_id: simulated-camera
  adapter_version: 1.0.0
```

Required behavior:

- stable resource identity within an enrollment;
- adapter and host provenance;
- explicit lifecycle and health;
- monotonic sequence for continuous observations;
- `FRESH`, `AGING`, `STALE`, or `DEAD` freshness derived from a declared cadence;
- capabilities and limits that can be revoked or tightened at runtime.

## Command Envelope

```yaml
schema_version: ghost.command.v1
command_id: command-example
session_id: session-example
actor_id: actor-example
resource_id: resource-example
capability: move.translate
parameters:
  distance_m: 0.1
authority_ref: authority-example
envelope_revision: 7
sequence: 103
issued_at: 2026-01-01T00:00:00Z
expires_at: 2026-01-01T00:00:01Z
ttl_ms: SIMULATOR_PROFILE_VALUE
idempotency_key: session-example-103
preconditions: []
```

Validate in a fail-closed order:

1. strict parse and schema version;
2. identity and active session;
3. sequence, replay, and idempotency;
4. authority scope and expiry;
5. current envelope revision and preconditions;
6. resource health and observation freshness;
7. parameter types and device-specific bounds;
8. trusted-clock/skew policy and command expiry;
9. dispatch to the adapter and reflex boundary.

Treat wall-clock `issued_at` and `expires_at` as audit and cross-system checks, not the sole safety clock. Reject untrusted timestamps or skew outside the declared bound. On acceptance, compute a local monotonic deadline from the smaller of the bounded `ttl_ms`, remaining wall-clock lifetime, and policy cap. Recheck the monotonic deadline at dispatch and pass a remaining duration or locally enforceable deadline across the reflex boundary. Malformed, unknown, rejected, or expired input must not refresh the reflex watchdog.

## Authority Artifact

Include:

- authority ID and version;
- issuer and authorized actor/session;
- resource and capability scope;
- constraints and exclusions;
- issue, activation, and expiry times;
- revocation reference and current status;
- required human or independent-review gates.

Treat a UI state label as presentation, not the authority artifact itself.

An exported authority record is audit evidence only. Importing it never transfers identity, trust, credentials, grants, or current authorization; the destination authenticates independently and issues a new local authority artifact.

## Operational Envelope

```yaml
schema_version: ghost.envelope.v1
revision: 7
session_id: session-example
resource_scope: [resource-example]
available_capabilities: [move.translate, safety.hold]
authorized_capabilities: [move.translate, safety.hold]
limits: {}
required_health: []
required_observers: []
lost_link:
  trigger: declared_heartbeat_timeout
  transition: device_specific_safe_state
valid_from: 2026-01-01T00:00:00Z
valid_until: 2026-01-01T00:05:00Z
```

Keep `available_capabilities` separate from `authorized_capabilities`: **CAN DO is not MAY DO**. Numeric limits and lost-link transitions come from the actual device or an explicitly marked simulator profile, never from copied examples.

## State Transition Record

An STR should include:

- schema version, transition ID, session ID, and monotonic sequence;
- wall-clock and monotonic timestamps;
- actor, authority reference, and envelope revision;
- pre-state digest or snapshot reference;
- requested intent and normalized semantic command;
- validation and policy decision, including rejection reasons;
- adapter dispatch and reflex acknowledgement;
- observations and evidence references;
- post-state digest or snapshot reference;
- result status, error, safety intervention, and proposed next state.

Record rejected consequential requests as well as successful actions. Preserve append-only provenance; use later correction events rather than silently rewriting history.

## Experience Package

Minimum portable package:

```text
GhostSession-<opaque-id>/
  manifest.json
  identity_provenance.json
  mission.json
  resource_graph.json
  authority_events.jsonl
  operational_envelope.json
  timeline.jsonl
  transitions.jsonl
  events.jsonl
  lessons.json
  summary.md
```

The manifest declares schema versions, hashes, redaction state, retention policy, and optional local-only media references. Identity provenance uses redacted or opaque identifiers; authority events contain decisions and evidence, never reusable grants. Import is inert until the destination separately authenticates the actor, enrolls resources as needed, and issues new authority. Do not place credentials, provider tokens, private keys, or unnecessary account identifiers in the package.

## Adapter Boundaries

Provider-protocol adapters should be replaceable implementations of a small boundary that can:

- translate external tool or protocol requests into an inert `ghost.action-proposal` that carries no dispatch authority;
- present authorized capability descriptors and observations;
- translate structured results and errors back to the provider.

Ghost Core alone validates an action proposal against identity, current authority, resource health, freshness, policy, and the operational envelope before constructing an authenticated, bounded dispatch for the Host. Provider adapters never construct executable commands or bypass Core policy.

Identity/account and persistence adapters should independently:

- map an already authenticated external actor/account to an internal actor/session reference;
- keep credentials and provider account identifiers outside Core domain state;
- persist or retrieve portable knowledge through authorized `get`, `put`, `append`, and `list`-style operations;
- require fresh destination authentication and authority when importing cross-account packages;
- refuse credential sharing, account impersonation, or source-authority reuse.

Core composes these separate boundaries; it does not assume that one provider equals one identity store or one persistence backend.

Device adapters should:

- declare the semantic capabilities and measured bounds they implement;
- translate valid semantic commands into protocol-specific messages;
- normalize health, telemetry, and acknowledgements;
- expose a device-specific safe transition;
- tolerate rejection or unavailability of lower-layer commands.

Provider-specific types and account-backend types must not leak into device adapters. Device protocol types must not leak into provider-protocol or identity/account boundaries, or into Core domain state.

