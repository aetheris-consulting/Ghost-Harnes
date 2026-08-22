# Verification and Physical Gates

## Simulation Acceptance Matrix

Each scenario needs a deterministic setup, observable expected outcome, STR/event evidence, and cleanup.

| Scenario | Required outcome |
|---|---|
| Boot or restart | System is disarmed and consequential tools are unavailable |
| Zero Gate incomplete | Command rejected before adapter dispatch |
| Malformed or unknown input | Rejected; watchdog is not refreshed |
| Duplicate or replayed sequence | Rejected or idempotently returned; no repeated actuation |
| Expired command | Rejected before dispatch |
| Expired or revoked authority | Command rejected and recorded |
| Envelope violation | Command rejected with violated bound identified |
| Envelope tightens mid-session | Affected queued commands are invalidated or revalidated |
| Observation ages | Resource moves through `FRESH`, `AGING`, `STALE`, and `DEAD` |
| Resource degrades | Dependent capabilities are reduced and the envelope is recomputed |
| Resource revokes or detaches | Capability disappears and dependent work pauses or fails safe |
| Heartbeat loss | Reflex layer enters the declared device-specific safe state |
| Client cannot meet cadence | Arming/authorization is refused or autonomy is downgraded |
| Reflex rejects command | Core records the override and does not report false success |
| Rundown | System disarms, flushes records, closes resources, and packages evidence |
| Recovery | Requalification is required before returning to an actionable state |

Use fault injection and controlled clocks where possible. Avoid tests that only match log wording; assert state, dispatch count, expiry, resource availability, and recorded evidence.

For the first simulated vertical slice, the blocking minimum is boot-disarmed behavior, incomplete Zero Gate rejection, malformed and unauthorized input rejection, command expiry, heartbeat loss, resource detach or revocation, reflex rejection, STR evidence, and clean rundown. Add the remaining matrix before a real adapter can advance toward physical readiness.

## Layered Safety Review

### AI and workflow layer

- semantic, bounded capabilities only;
- explicit authority and operational envelope;
- hold, abort, and rundown behavior;
- no unrestricted shell or raw device primitive exposed as a capability.

### Ghost Core and Host layer

- strict schema validation and fail-closed policy;
- health, freshness, replay, and expiry enforcement;
- append-only audit and STR evidence;
- safe degradation on connection loss;
- authenticated, encrypted external transport when not loopback-only.

### Hazardous actuation: reflex and safety chain

- boots disarmed with neutral or de-energized outputs;
- accepts only narrow, validated, short-duration commands;
- unknown/malformed input cannot refresh the watchdog;
- local watchdog and device-specific safe transition;
- measured current, voltage, thermal, velocity, acceleration, and travel limits as applicable;
- immediate physical E-stop dominance through direct hazardous-energy inhibition or a safety-rated chain;
- latched faults and explicit recovery/requalification;
- no dependency on AI, cloud, network, Core, or host OS to enter a safe state.

### Non-actuating resources

- least-privilege access and scoped credentials;
- privacy, consent, retention, and redaction controls for sensors and recordings;
- thermal, storage-integrity, and recoverable-write limits where applicable;
- safe revocation and cleanup without data leakage or corruption.

## Physical-Readiness Gate

A readiness report may be produced without live-hardware authority. Classify each proposed live action and do not let authorization for one tier silently authorize a higher tier:

| Tier | Activity | Minimum posture |
|---|---|---|
| 0 | Offline artifact, code, log, or documentation review | No device connection; protect sensitive data |
| 1 | Read-only live discovery or diagnostics | Exact device authorization, least privilege, no state-changing command |
| 2 | Disarmed firmware maintenance | Actuator energy isolated, exact artifact/version/hash, recovery path, no arming |
| 3 | Energized bench test with outputs inhibited | Tested safety chain, operator present, fixture or mechanical isolation |
| 4 | Bounded isolated actuation | Full applicable gate below, low-energy envelope, containment, immediate stop path |

Public, unrestricted, or high-consequence operation is not a routine next tier. It requires a separate domain-specific workflow and authority.

Before live work, require the items applicable to its tier:

- explicit current-task user authorization for the exact hardware action;
- identified device, workspace, operator, and test boundary;
- for hazardous actuation, independent direct energy inhibition or a safety-rated E-stop chain tested and reachable;
- actuator mechanically isolated, wheels unloaded, or test fixture secured for first motion;
- human operator present with a rehearsed stop and recovery procedure;
- device-specific safe state established—hold, brake, coast, retract, park, and de-energize are not interchangeable;
- real hardware limits derived from datasheets, measurement, and risk assessment;
- watchdog, command expiry, replay protection, and heartbeat loss tested;
- firmware artifact identified by version and hash, with signing, secure boot, or attestation required when supported and justified by the threat model; update path disabled while armed;
- geofence or physical containment established where applicable;
- observation freshness and required observer channels verified;
- rollback, disarm, and fault-recovery procedure documented;
- logs and STR recording active without collecting unnecessary sensitive data.

If any critical item is absent, return a blocked readiness finding and continue only with simulation, documentation, or isolated bench work that remains authorized.

## High-Consequence Boundaries

Weapons and targeting are outside this skill. Do not design, integrate, or operate them under this workflow; follow governing safety policy.

Do not treat this workflow as sufficient authorization or certification for other high-consequence domains such as:

- public-road vehicles or autonomous driving;
- flight or drones;
- medical devices or human/animal experimentation;
- high-energy machinery;
- human-contact manipulation;
- operation in public or uncontrolled environments.

Those domains require a separate specialized workflow and appropriate legal, ethical, engineering, and institutional authority. Ghost Harness controls alone never establish permission or safety.

## Privacy and Experience Handling

Raw experience can contain faces, voices, precise location, interiors, browsing activity, device identifiers, and sensitive telemetry. Default to:

- collection minimization;
- local storage;
- explicit recording and transfer authority;
- short retention unless justified;
- redacted summaries and opaque identifiers;
- hashes and references instead of duplicating media;
- separate authorization for uploading or sharing session packages.

## Readiness Labels

Use evidence-based labels with scope:

- `architecture-reviewed`;
- `contracts-validated`;
- `simulation-verified`;
- `adapter-verified`;
- `physical-readiness-reviewed-blocked`;
- `physical-readiness-reviewed-pass`.

Do not use `safe`, `certified`, `production-ready`, or `authorized` without the corresponding external authority and evidence.

