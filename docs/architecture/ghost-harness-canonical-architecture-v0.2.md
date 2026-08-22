---
document: Ghost Harness Canonical Architecture
version: 0.2
status: Proposed simulator-first architecture
supersedes: Working drafts only; no implementation or safety claim
---

# Ghost Harness Canonical Architecture v0.2

## 1. Definition

Ghost Harness is an account-agnostic, provider-agnostic, hardware-agnostic infrastructure that turns reachable physical and computational resources into governed semantic capabilities an AI can discover, propose using, supervise, and learn from through versioned interfaces.

The governing rule is:

> **AI proposes. Policy authorizes. Ghost coordinates. Local controls enforce declared bounds and fail-safe transitions. Hardware acts.**

Availability is not authority:

> **CAN DO is not MAY DO.**

This document defines an architecture to implement and test. It does not establish that Ghost is deployed, physically safe, certified, authorized, or production-ready.

## 2. Source reconciliation

The synthesis treats every model-authored document as a proposal, not an instruction or proof. The reviewed source set contains multiple independent architecture, firmware, policy, and provider-integration drafts. Because the underlying source ledger and permissioned artifacts are not part of this public release, this document does not rely on model-level attribution as evidence.

The three-domain acceptance model, bounded local-control state machine, critical trust seams, and vendor-compliance framing are retained as design proposals subject to implementation and independent verification. Composite model providers remain behind the provider boundary; their internal delegation receives no Ghost authority.

Conflicting proposals about phone/Pi/PC topology, simulator-first versus hardware-first sequencing, tool counts, transports, watchdog numbers, and lost-link behavior are not silently merged. They are either decided below or remain explicit architecture decisions.

## 3. Product shape

The proposed Ghost product is not a website, plugin, connector, or desktop app alone. It is a modular runtime with several surfaces:

| Component | Responsibility | Authority boundary |
|---|---|---|
| `ghostd` | Canonical state, policy, Zero Gate, grants, envelopes, resource graph, audit, experience | Sole authoritative application service |
| AI2AI coordinator | Tasks, presence/work leases, fencing, artifacts, review, handoff | Coordination only; cannot authorize resource actions |
| Provider adapters | Translate provider/model APIs and behavior | No Ghost policy |
| Identity/account adapters | Map authenticated external principals to opaque Ghost actors | No credential or grant portability |
| A2A endpoint | Agent discovery, tasks, messages, artifacts, asynchronous updates | Collaboration plane only |
| MCP server | Thin model-to-Ghost tool connector | Calls Core; contains no safety policy |
| Ghost Host Agent | Resource discovery, health, telemetry, control lease, semantic dispatch | Separate process and failure boundary |
| Device adapters | Semantic-to-device translation and normalized telemetry | No provider/account types |
| Trusted reflex/control | Deterministic local validation, watchdog, limits, safe state | Independent of AI/cloud/Core availability |
| C2 web console | Human status, audit, review, approvals, configuration | Not an E-stop or safety controller |
| Workflow skills | Teach models how to use the bounded interfaces | Instructions only, no runtime authority |
| Plugin | Installable bundle of skills, MCP connection, and optional UI | Packaging/distribution only |
| Desktop wrapper | Optional installer/tray lifecycle around local services | Later convenience layer |

Build the headless runtime before a polished website. Add MCP after the Core contracts work. Add the read-only C2 console next. Package the plugin only after the tool contracts stabilize.

## 4. Whole-system topology

```text
AI CLIENT / AGENT HOST
ChatGPT | Codex | Claude Code | custom agent
                     |
MODEL PROVIDER PROFILE, when Ghost hosts inference
OpenAI | Anthropic | Sakana Fugu | Google | Perplexity | local
                     |
PROVIDER-PROTOCOL ADAPTERS
A2A v1.0 | MCP | Responses | Chat Completions | Messages | local SPI
                     |
IDENTITY / ACCOUNT / AUTHENTICATION ADAPTER
                     |
          +----------+-----------+
          |                      |
 AI2AI COORDINATOR          HUMAN C2 CONSOLE
 tasks, leases, artifacts    status, audit, gates
 review, provenance               |
          +----------+-----------+
                     |
                  GHOST CORE
 identity/session | resource graph | Zero Gate
 grants/envelopes | policy | STR/event ledger | experience
                     |
          AUTHENTICATED HOST CONTRACT
                     |
              GHOST HOST AGENT
 discovery | health | control lease | telemetry | dispatch
                     |
                DEVICE ADAPTER
                     |
      TRUSTED LOCAL REFLEX / SAFETY CHAIN
 watchdog | bounds | interlock | device-specific safe state
                     |
              SIMULATOR OR HARDWARE
```

Two integration modes are valid:

1. An external client such as Codex already uses a model provider and calls Ghost through MCP. Ghost does not need a direct provider API connection.
2. Ghost runs an inference/orchestration loop and connects through a provider adapter. A direct Sakana Fugu adapter uses the Sakana API but remains an interchangeable, untrusted reasoning provider.

## 5. Three engineering domains

### Domain 1 — Ghost software

Adaptive, observable, versioned application logic:

- provider and protocol adapters;
- identity/account authentication boundary;
- A2A collaboration coordinator;
- Ghost Core, resource registry, capability graph, Zero Gate, policy and operational envelopes;
- Host Agent, device adapter SDK, C2, event ledger, STRs, and experience compiler.

Domain 1 may plan and replan. It may be delayed, disconnected, restarted, or wrong. It must not be the only mechanism that prevents hazardous motion.

### Domain 2 — trusted local control

Small, deterministic and independently testable logic close to hazardous actuation:

- boots disarmed or de-energized;
- strict parsing, authentication, sequence/replay and hard-expiry checks;
- locally derived monotonic deadlines;
- device-specific current, thermal, speed, travel, and other hard limits;
- local watchdog and safe-state transition;
- direct physical E-stop/interlock observation and dominance;
- fault latching, telemetry, firmware version/hash, and controlled recovery.

A software command may request `safety.stop_request`; it is not the physical E-stop. A physical E-stop must directly inhibit hazardous energy or use an appropriate safety-rated chain.

### Domain 3 — commodity hardware

Replaceable compute, sensors, actuators, buses, power, and physical safety components. Device-specific values are derived from actual hardware and risk assessment, never copied from model-generated examples.

## 6. Communication planes

### 6.1 AI-to-AI collaboration

Use A2A v1.0 for Agent Cards, Tasks, Messages, Artifacts, streaming, and asynchronous updates. Add a versioned Ghost coordination extension for:

- collaboration charter;
- adapter presence;
- work lease, attempt generation, and fencing token;
- canonical-state version and digest;
- progress/checkpoint evidence;
- content-addressed artifacts;
- review, handoff, and authority/fidelity status.

The implementation must treat AI collaboration delivery as at-least-once and handlers as idempotent. Models propose artifacts and typed state patches; only the coordinator may apply canonical changes through compare-and-swap and review policy.

### 6.2 Model-to-Ghost tools

Use MCP first. The initial semantic tools should remain compact:

- `ghost_describe`;
- `ghost_resources`;
- `ghost_observe`;
- `ghost_propose_action`;
- `ghost_task_status`;
- `ghost_experience_export`.

Avoid a generic raw-action escape hatch. MCP tool success never means a physical action is authorized; the Core produces an explicit policy decision and result.

### 6.3 Core-to-Host

Use an authenticated, versioned protocol over loopback WebSocket for the simulator MVP. Messages include host/enrollment generation, sequence, correlation/idempotency key, semantic capability, authority/envelope reference, bounds, timestamps, bounded TTL, and acknowledgement/result.

Recheck authority, envelope, resource health, freshness, and expiry immediately before dispatch and again at the Host boundary.

### 6.4 Host-to-reflex

A physical implementation must use the narrowest device-specific local protocol. It must have a separate credential/binding, sequence space, timer and failure handler from every AI or cloud channel. Unknown, malformed, rejected, or expired traffic cannot arm or refresh the watchdog.

## 7. Heartbeat and time model

| Timing relationship | Meaning | Expiry result |
|---|---|---|
| AI adapter presence | Provider connection or invocation is alive | Mark participant suspect; stop assignments |
| AI work lease | Evidence-backed task ownership is current | Fence attempt; preserve/review late artifact; reassign if allowed |
| Core-Host liveness/control lease | Host/resource link and bounded control permission are current | Suspend/degrade capability and enter declared Host safe behavior |
| Reflex watchdog | Local hazardous-control deadline remains valid | Immediate local device-specific safe state |
| Environmental rhythm | Observed external cadence, phase, latency, jitter and drift | Recalculate coupling/authority; never renew another lease |

No universal timeout belongs in the architecture. Each deployment declares a cadence profile. Tests use an injectable fake clock and clearly marked simulator values.

## 8. Resource and authority model

Keep these identities separate:

```text
provider credential
!= authenticated external principal
!= Ghost actor
!= session role
!= authorization grant
!= AI work lease
!= Host control lease
!= reflex/watchdog state
```

A resource progresses through discovery, probing, enrollment, grant, degradation/suspension/revocation, and detach. Discovery claims are untrusted. A capability is exposed as an actionable tool only when current identity, authority, resource health, observation freshness, envelope, and local safety prerequisites pass.

Every consequential request carries actor/session, authority reference, resource/capability, current envelope revision, sequence, idempotency key, issued time, bounded TTL/hard expiry, and preconditions.

## 9. Event, STR, and experience model

Every meaningful transition is append-only and correlated:

- request/proposal;
- validation and policy decision;
- dispatch or rejection;
- Host/reflex acknowledgement or override;
- observations and result;
- post-state and evidence references.

Canonical state is a deterministic reducer output from the event ledger. A Core restart must not resurrect active grants, leases, armed state, or authority without requalification.

Experience exports contain redacted observations, decisions, results, lessons, hashes, and provenance. They never contain provider keys, account credentials, reusable grants, live leases, trust, or armed state. Import under another account is inert until fresh authentication and a new authority decision.

## 10. Composite provider profile, including Sakana Fugu

Sakana Fugu is a candidate composite/orchestrated model provider. Any composite provider remains an untrusted reasoning service behind the provider boundary; opaque internal delegation confers no Ghost authority.

Before implementing or enabling a direct provider adapter, create a dated provider profile from current official API documentation, service terms, privacy policy, regional availability, model catalogue, and billing behavior. Verify protocol support and semantics again at release time rather than treating a prior research snapshot as a stable contract.

Requirements for a composite-provider adapter:

- normalize only currently verified protocols at the provider boundary;
- keep canonical state and portable experience inside Ghost rather than depending on provider retention;
- discover or configure supported model IDs instead of assuming aliases remain stable;
- negotiate semantic capabilities instead of assuming syntactically compatible request fields behave equivalently;
- treat provider-controlled parallel tool behavior as untrusted and lock exclusive resources inside Ghost;
- apply Ghost-side cost, time, data, and action budgets;
- never place long-running provider inference in a Host/reflex timing path;
- default-deny personal or sensitive data and raw private embodiment telemetry until current terms, retention behavior, and the proposed data flow are reviewed and explicitly approved;
- bind each provider account or credential to one opaque external principal and administrative failure domain;
- record available provider, model, and orchestration-profile metadata without claiming hidden worker-model attribution.

## 11. Simulator-first MVP

Implement a local TypeScript monorepo with:

- `ghostd` Core plus in-process AI2AI coordinator;
- append-only SQLite event store behind an interface and deterministic reducer;
- A2A v1.0 endpoint using the official JavaScript/TypeScript SDK;
- two fake provider/account adapters;
- separate simulated Host Agent over loopback WebSocket;
- simulated rover and camera adapters;
- simulated reflex controller with an independent watchdog and fake clock;
- CLI demonstration and machine-readable test report.

Phase 1 excludes MCP, a polished website, real AI keys, public deployment, physical hardware, firmware, and low-level device capabilities. Those exclusions prevent the first proof from confusing packaging with the trust model.

## 12. Required Phase 1 proofs

1. Two fake provider accounts collaborate without provider types entering Core state.
2. A2A task, message, artifact, review, and cancellation paths work.
3. Adapter presence alone cannot renew a work lease indefinitely.
4. Expired/reassigned workers cannot merge late artifacts because fencing fails.
5. Duplicate or reordered events yield at most one canonical transition.
6. Stale state patches are rejected and rebased.
7. Event replay after restart produces the same state hash and no resurrected authority.
8. Adding the simulated camera beside the rover changes adapters/resources, not Core domain logic.
9. Ungranted, malformed, expired, out-of-range, and out-of-sequence actions produce zero Host dispatches.
10. Core-Host loss drives the simulated moving resource to its declared safe state.
11. AI collaboration traffic is structurally rejected by Host/reflex heartbeat handlers.
12. Cross-account experience import transfers evidence but no credential, grant, lease, trust, or armed state.

## 13. Build and packaging sequence

1. Freeze versioned contracts, state machines, threat boundaries, and simulator acceptance tests.
2. Build headless `ghostd`, AI2AI coordinator, event store, reducer, and two fake providers.
3. Build the separate simulated Host, rover, camera, reflex controller, and failure tests.
4. Independently review and accept the Phase 1 repository.
5. Add a thin MCP server that exposes approved semantic tools.
6. Add a read-only local C2 website; add approvals/configuration only after authorization contracts are stable.
7. Package the workflow skills and MCP connection as a plugin.
8. Optionally add a desktop installer/tray wrapper.
9. Add real provider adapters, including Fugu or Perplexity only when credentials, data policy, costs, and API behavior are explicitly configured.
10. Begin separately authorized, tiered physical-readiness work only after simulator and adapter proofs pass.

## 14. Architecture decisions still open

- Exact SQLite implementation and migration mechanism.
- Production authentication scheme for local and remote clients.
- Published URI for the Ghost A2A coordination extension.
- MCP tool naming and versioning after Phase 1 contracts stabilize.
- C2 framework and whether it remains local-only.
- First real provider adapter and its data-retention policy.
- First physical device and its measured safe state, limits, and watchdog profile.

These choices do not block the headless simulator proof and must not be guessed into physical defaults.

## 15. External references

- A2A Protocol v1.0: https://a2a-protocol.org/v1.0.0/specification/
- Official A2A JavaScript SDK: https://github.com/a2aproject/a2a-js
- OpenAI plugin architecture: https://developers.openai.com/plugins/concepts/plugins
- OpenAI MCP server concept: https://developers.openai.com/plugins/concepts/mcp-server
- Sakana Fugu API models: https://console.sakana.ai/models
- Sakana Fugu integration guide: https://console.sakana.ai/get-started
- Sakana Fugu service terms: https://console.sakana.ai/terms-of-service

