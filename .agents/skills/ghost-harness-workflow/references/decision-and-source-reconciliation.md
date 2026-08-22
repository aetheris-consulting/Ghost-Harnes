# Decision and Source Reconciliation

Use this reference when requirements come from multiple AI drafts, conversations, diagrams, repositories, or status reports.

## Evidence Classification

Create a compact ledger:

| Item | Category | Evidence | Confidence | Action |
|---|---|---|---|---|
| User-stated objective | Requirement | Current request | High | Preserve |
| Existing test passes | Verified fact | Reproduced locally | High | Cite result |
| “Architecture frozen” | Status claim | Model-authored draft | Low | Do not inherit |
| Watchdog is 1000 ms | Design proposal | Example config | Low | Measure/decide |

Categories are `requirement`, `verified fact`, `proposal`, `assumption`, `unverified claim`, `contradiction`, and `unsafe example`.

Do not preserve model identities, call signs, signatures, personal names, locations, account identifiers, timestamps, session IDs, or hardware-specific values unless they are necessary, authorized project facts.

## Decision Card

Record decisions that affect contracts or safety:

```yaml
decision_id: GH-ADR-001
status: proposed
question: Where does Ghost Core run for the first vertical slice?
options:
  - local process
  - local container
  - edge host
selected: local process
rationale: Minimum simulator complexity; no external exposure required.
evidence: []
consequences: []
revisit_when: Physical Host Agent integration begins.
```

At minimum decide or explicitly defer:

- MVP proof and acceptance test;
- Core and Host topology;
- provider-protocol adapter boundary;
- identity/account authorization and persistence boundary;
- internal and external transport;
- capability vocabulary and tool surface;
- client cadence and maximum tolerable latency;
- resource freshness thresholds;
- device-specific safe state and lost-link policy;
- command and authority expiry;
- persistence and experience-retention policy;
- simulator-to-physical promotion criteria.

## Known Source Contradictions

Do not silently combine these competing proposals:

- phone-first, Pi-first, PC-first, or distributed hosting;
- hardware-first, persistence-first, or simulator-first build order;
- six or seven convenience tools versus a generic action endpoint;
- seven capability families versus an eighth `system` family;
- REST, MCP, WebSocket, MQTT, serial, BLE, or vendor transports;
- fixed watchdog examples ranging from hundreds to thousands of milliseconds;
- lost-link behavior described as stop, hold, brake, park, or return;
- network-connected reflex control versus a local no-network safety layer;
- “firmware never changes” versus controlled signed maintenance;
- a software neutral-throttle command described as a physical E-stop;
- architecture-only material presented as implemented, running, or proven.

## Safe Defaults for an Unresolved New Project

Use these only when the user has not supplied a different requirement and the choice does not create physical risk:

- simulator-first vertical slice;
- Core and simulated Host on one local machine;
- loopback-only listener or in-process transport;
- compact semantic capability surface with no raw action escape hatch;
- locally enforced, deterministic simulated reflex controller;
- test-only cadence and timeout values clearly marked as non-physical;
- controlled firmware versioning with no update while armed;
- local, minimized experience retention;
- separate mock provider-protocol and identity/account/persistence adapters before live credentials;
- explicit second adapter or device-class test as the agnosticism proof.

## Unsafe Generated Firmware Pattern

Reject any example where:

- arbitrary or unknown input refreshes the watchdog;
- unknown commands arm or unlock the controller;
- commands lack session, sequence, bounds, and hard expiry;
- a claimed no-allocation design uses dynamic strings or heap allocation;
- no independent physical E-stop or measured electrical/thermal limits exist;
- neutral throttle is labeled a physical E-stop;
- pins, PWM ranges, polarity, or timeouts are copied as universal defaults;
- motion persists indefinitely until another command arrives.

Such code may be retained only as a negative test fixture, never as production firmware.

## Reconciliation Output

Deliver:

1. durable consensus;
2. verified current state;
3. unresolved contradictions;
4. decisions taken with rationale;
5. claims intentionally rejected or deferred;
6. the smallest test that can resolve the next important uncertainty.

