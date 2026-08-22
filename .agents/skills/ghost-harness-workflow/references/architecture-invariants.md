# Architecture Invariants

Use these as durable constraints. Treat topology, language, vendor, protocol, and device choices as replaceable decisions.

## Stable System Boundary

```text
AI / agent / account
        |
provider-protocol adapter
        |
identity/account authorization and persistence boundary
        |
Ghost Core
  identity and session
  resource registry and capability graph
  Zero Gate and authority
  operational envelope and safety broker
  mission/workflow state
  C2 state, audit, STRs, experience compiler
        |
Host Interface
        |
Ghost Host Agent and device/transport adapters
        |
resource or simulator

hazardous actuation only:
device adapter -> independent reflex/safety chain -> actuator energy
```

The Host Interface is a trust and failure-containment boundary. Above it, software may be networked, nondeterministic, frequently updated, or temporarily unavailable. For hazardous actuation below it, active physical safety must be local, deterministic, bounded, and independent of model or cloud availability. Non-actuating resources instead require controls appropriate to their hazards, such as least privilege, privacy, access isolation, thermal protection, data integrity, and recoverable writes.

## Non-Negotiable Invariants

1. **Core is provider-independent.** Provider names, API request shapes, account tokens, and model-specific tool semantics stay in adapters.
2. **Resources become capabilities.** The model sees governed semantic operations, not raw device handles or low-level control primitives.
3. **Availability is not authority.** A discovered capability is not actionable until identity, session, policy, health, and operational-envelope checks pass.
4. **Every consequential command is bounded.** It has an attributable actor/session, authorization reference, sequence or idempotency control, declared limits, timestamp, and hard expiry.
5. **Every meaningful transition is observable.** Record request, policy decision, dispatch, result, safety intervention, and evidence references in an STR or event ledger.
6. **Safety degrades locally.** Loss of AI, Core, network, host, or heartbeat results in a device-specific safe transition enforced below the Host Interface.
7. **Physical E-stop dominates hazardous energy.** A UI button or semantic stop request is not the physical E-stop. The physical mechanism must directly inhibit hazardous energy or use a safety-rated chain; merely signaling a general-purpose controller is insufficient.
8. **Resource change revokes assumptions.** Attach, detach, degradation, suspension, or revocation changes the resource graph and forces affected envelopes and workflows to be recomputed.
9. **Firmware is bounded and controlled.** No safety-control update while armed. Every artifact has an identifiable version and hash; maintenance is disarmed, controlled, recoverable, and followed by requalification. Require signing, secure boot, or attestation when the hardware supports it and the threat model calls for it.
10. **Continuous data has time semantics.** Timestamp and sequence streams at capture, enforce freshness, and preprocess high-rate data near the resource. Do not treat an untimestamped feed or raw high-bandwidth stream to a language model as a reliable observation path.
11. **Raw experience is minimized.** Video, audio, GPS, interiors, faces, and telemetry stay local when feasible; recording, retention, redaction, and transfer are explicit policy decisions.
12. **Agnostic does not mean unauthorized.** Provider, account, and hardware interchangeability never bypasses authentication, permissions, vendor policy, or user authority.
13. **Claims follow evidence.** Architecture drafts and generated code do not establish that a component is implemented, safe, running, or proven.

## Semantic Capability Families

Use a compact, versioned vocabulary. The initial families are:

- `sense`: observe, capture, listen, position, depth, state;
- `orient`: look, scan, localize, map;
- `move`: translate, rotate, navigate, hold;
- `manipulate`: grasp, release, place;
- `communicate`: speak, display, signal, transmit;
- `maintain`: charge, dock, diagnose, update;
- `safety`: hold, abort, return, stop_request.

Compute, storage, networking, time, and power may be modeled as resource classes and governed system services. Add a separate `system` capability family only through a recorded versioning decision; never let it become an unrestricted shell or device escape hatch.

Expose physical E-stop state as observation/telemetry such as `safety.physical_estop_state`. Never label a software stop request as the physical E-stop.

## Lifecycle Boundaries

The nominal session path is `UNORIENTED -> ORIENTING -> READY -> AUTHORIZED -> RUNNING -> RECONCILING -> RUNDOWN -> CLOSED`, but it is not the only path.

| Current session state | Important permitted transitions |
|---|---|
| `UNORIENTED` | `ORIENTING`, `RUNDOWN`, `CLOSED` |
| `ORIENTING` | `READY`, `HOLD`, `FAULT`, `RUNDOWN`, `CLOSED` |
| `READY` | `AUTHORIZED`, `HOLD`, `RUNDOWN`, `CLOSED` |
| `AUTHORIZED` | `RUNNING`, `HOLD`, `FAULT`, `RUNDOWN`, `CLOSED` |
| `RUNNING` | `HOLD`, `FAULT`, `RECONCILING`, `RUNDOWN`, `CLOSED` |
| `HOLD` | `ORIENTING`, `AUTHORIZED`, `RUNDOWN`, `CLOSED` after required checks |
| `FAULT` | `ORIENTING`, `RUNDOWN`, `CLOSED` after safe transition and fault handling |
| `RECONCILING` | `RUNNING`, `HOLD`, `RUNDOWN`, `CLOSED` |
| `RUNDOWN` | `CLOSED` |

Emergency physical safety acts immediately; record reconciliation may finish afterward. A direct transition to `CLOSED` is allowed only when the relevant lower layer is already safe or independently fails safe.

The nominal resource path is `DISCOVERED -> PROBING -> ENROLLED -> GRANTED`, with `DEGRADED`, `SUSPENDED`, `REVOKED`, and `DETACHED` as event-driven states rather than mandatory sequential steps.

| Current resource state | Important permitted transitions |
|---|---|
| `DISCOVERED` | `PROBING`, `REVOKED`, `DETACHED` |
| `PROBING` | `ENROLLED`, `SUSPENDED`, `REVOKED`, `DETACHED` |
| `ENROLLED` | `GRANTED`, `SUSPENDED`, `REVOKED`, `DETACHED` |
| `GRANTED` | `DEGRADED`, `SUSPENDED`, `REVOKED`, `DETACHED` |
| `DEGRADED` | `GRANTED`, `SUSPENDED`, `REVOKED`, `DETACHED` |
| `SUSPENDED` | `GRANTED` after requalification, `REVOKED`, `DETACHED` |
| `REVOKED` | `PROBING` only as a new enrollment generation, or `DETACHED` |
| `DETACHED` | `DISCOVERED` only as a newly observed instance/generation |

## Proof of Agnosticism

One moving rover proves a rover path. It does not prove the harness abstraction. Stronger evidence is:

- a provider-protocol adapter can be replaced without changing identity/account, domain state, or device adapters;
- an identity/account or persistence backend can be replaced without changing provider protocol, domain state, or device adapters;
- a second simulated device class can be added without changing Core domain logic;
- a redacted experience package can be imported into another account only after fresh destination authentication and a new authority decision, without transferring source identity, trust, credentials, or grants.

