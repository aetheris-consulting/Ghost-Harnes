# Heartbeat, Rhythm, and Coupling

The word `heartbeat` names several different timing relationships. Keep them separate in schema, transport, credentials, sequence space, cadence, authority, and failure handler.

## Liveness and rhythm taxonomy

| Class | Purpose | Producer | Failure response |
|---|---|---|---|
| AI adapter presence | Shows an AI/provider adapter is reachable or processing | Provider adapter/orchestrator | Mark `SUSPECT`; stop new assignments |
| AI work progress | Supplies evidence that a leased attempt advanced | AI worker through adapter | Fence or reassign the attempt when its work lease expires |
| Core-Host liveness | Shows an authenticated Host Agent and resource set remain current | Host Agent | Degrade/suspend resources and recompute envelopes |
| Reflex watchdog | Maintains short-lived local permission for hazardous actuation | Trusted local Host supervisor | Enter the device-specific safe state locally |
| Environmental rhythm | Describes observed cadence, latency, cycles, phase, and drift | Observer/resource model | Recompute coupling and authority; never treat as liveness |

Never let AI presence/progress or cloud-service traffic refresh a Host/reflex deadline. Never keep hardware armed while waiting for a model response.

## Cadence profiles

Do not hardcode one universal interval. Declare a profile with:

```yaml
schema_version: ghost.cadence-profile.v1
profile_id: browser-coding-worker
presence_interval_ms: configured-value
presence_ttl_ms: configured-value
progress_max_silence_ms: configured-value
work_lease_hard_limit_ms: configured-value
grace_policy: configured-policy
progress_event_required_on_change: true
clock_source: local_monotonic_plus_wall_clock
declared_max_skew_ms: configured-value
```

Use a controlled fake clock for tests. A deployed profile derives from transport, task duration, provider latency, cost, risk, and recovery requirements. Long-reasoning providers require longer collaboration profiles; they do not justify longer physical watchdogs.

An AI worker cannot reliably self-ping while inference is blocked. Adapter presence may renew its presence lease, while only evidence-bearing progress/checkpoints renew work within a hard maximum.

## Environmental Rhythm Map

For work involving an evolving environment, Zero Gate may construct an optional rhythm map:

```yaml
schema_version: ghost.rhythm-map.v1
observed_at: 2026-01-01T00:00:00Z
observer_refs: [resource-id]
rhythms:
  - rhythm_id: thermal-cycle
    signal_ref: telemetry.temperature
    estimated_period_ms: value-or-null
    phase_ref: value-or-null
    latency_ms: value
    jitter_ms: value
    confidence: 0.0
    method: named-analysis-method
    sample_count: 0
    evidence_refs: [event-id]
    freshness: FRESH
```

Treat rhythm estimates as evidence-bearing hypotheses, not commands. A synchronized group of agents can still be collectively wrong; compare agent state to external evidence and observation freshness.

Suggested observation lifecycle:

```text
PROPOSED -> CORROBORATING -> CONFIRMED
                        \-> REJECTED
                        \-> STALE
```

Confirmation requires deterministic analysis or independent evidence, not agreement between language models.

## Coupling policy

For each relevant rhythm, choose an explicit relationship:

- `OBSERVE`: measure without adapting behavior;
- `SYNCHRONIZE`: match cadence when authorized and stable;
- `PHASE_LOCK`: maintain a bounded phase relationship;
- `COMPLEMENT`: coordinate a different but compatible cadence;
- `COUNTER`: act out of phase to oppose a measured trend;
- `DAMPEN`: reduce an unwanted oscillation;
- `DECOUPLE`: ignore an irrelevant or unsafe rhythm;
- `LEAD`: intentionally alter the environment's cadence.

`COUNTER`, `DAMPEN`, and especially `LEAD` require applicable authority, an expected-effects model, bounded envelope, reversibility assessment, and evidence. Default an unknown dynamic to `OBSERVE` or `DECOUPLE`, not synchronization.

```yaml
schema_version: ghost.coupling-policy.v1
rhythm_id: thermal-cycle
mode: OBSERVE
mission_ref: mission-id
authority_ref: authority-id
envelope_revision: 3
expected_effect: no-actuation
reversibility: full
valid_until: 2026-01-01T00:10:00Z
confidence_floor: 0.8
on_drift: DOWNGRADE_TO_OBSERVE
```

Confirmed rhythm may tune polling, batching, or scheduling inside an existing envelope. It cannot widen authority or modify a reflex heartbeat. An anomaly may tighten authority when policy permits; positive evidence never automatically broadens it.

## Authority and fidelity status

A collaboration progress event may report summarized system condition:

```yaml
authority_state: PROPOSE_ONLY
fidelity:
  contract_conformance: PASS
  acceptance_tests: PARTIAL
  drift_status: WITHIN_PROFILE
communication:
  canonical_digest_match: true
  schema_compatibility: true
```

Authority changes are decided by the coordinator/policy boundary, not by the reporting agent. Use a graded response to uncertainty:

1. continue inside the current bounded scope;
2. constrain scope and require independent review;
3. require explicit human approval;
4. hold, cancel, suspend, or revoke.

Do not automatically increase authority because several models agree. Increase requires evidence and the governing authority profile. Recovery from downgrade requires reorientation, health checks, and a new grant/lease generation.

## Failure cases to test

- presence or progress arrives after lease expiry;
- duplicate/reordered sequence or reused idempotency key;
- future or skewed timestamp;
- correct task with wrong attempt, lease generation, or fencing token;
- canonical digest/base-version divergence;
- claimed progress without evidence;
- provider stream disconnect and reconnect;
- coordinator restart and deterministic event replay;
- worker completes after reassignment;
- collaboration traffic is accidentally routed to a Host/reflex endpoint;
- environmental cadence becomes stale or changes phase;
- authority is downgraded during active work.

The required result for cross-layer routing is rejection before any Host lease, reflex watchdog, or actuator state changes.

