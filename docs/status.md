# Project Status

**Current readiness:** architecture, machine-readable architecture manifest, workflow artifacts, and a simulator-only Phase 1 implementation  
**Implementation status:** Version 2 simulator-only runtime in `implementation/`; audited, not independently reviewed  
**Hardware status:** no authorized integration  
**Publication baseline:** 2026-08-21 (implementation added 2026-08-22)

## Available

- Ghost Harness Canonical Architecture v0.2
- architecture-manifest JSON Schema and example
- semantic contract examples
- architecture and safety invariants
- simulator acceptance criteria
- Ghost Harness workflow skill
- Ghost Harness AI2AI coordination skill
- a simulator-only Phase 1 runtime in `implementation/` (Version 2): Ghost Core
  policy engine, AI2AI coordinator, event store, host protocol, two device
  simulators, two runnable daemons, and a deterministic CLI demonstration

## Not available

- MCP server or connector
- ChatGPT app or plugin
- website or operator console
- live provider adapters
- firmware or device adapters
- deployment configuration
- production security or safety certification
- authentication on either listener -- the A2A surface is unauthenticated and
  the Host WebSocket has no handshake secret, so any process running as the
  same local user holds full authority over the simulated devices
- an independent local safety chain; the reflex watchdog runs in-process
  inside the Host Agent

An earlier external prototype is excluded because it did not pass the required publication and independent-verification gates.

## Implementation verification status

The `implementation/` tree is Version 2. It builds clean under `strict`
TypeScript, passes 42 deterministic tests across 19 files, and runs a
seven-step end-to-end demonstration across two operating-system processes.

It has had one security and accuracy audit. Three code-level findings were
fixed in Version 2 and are covered by regression tests
(`implementation/tests/regression/audit-findings.test.ts`); four findings
remain open and are documented in `implementation/CHANGELOG-v2.md`. Passing
its own suite is not independent verification, and gate 5 below is still
outstanding.

## Claims boundary

The published documents are proposals and workflow guidance. Their presence does not establish that Ghost Harness is implemented, secure, deployed, physically safe, certified, or production-ready.

Schema validation establishes structural conformance only. It does not prove references resolve, code exists, controls work, or any consequential action is authorized.

Availability is not authority. A discovered resource, connected provider, installed skill, successful heartbeat, or passing simulation must not be treated as permission to perform a consequential action.

## Next gates

1. Record open architecture decisions as versioned ADRs.
2. Publish executable, machine-validated boundary and command schemas.
3. Implement a loopback-only simulator vertical slice.
4. Verify authorization, expiry, replay, fencing, heartbeat-loss, reflex-rejection, and restart behavior.
5. Complete independent boundary and supply-chain reviews.
6. Add an MCP surface only after Core authorization is non-bypassable.
7. Consider UI and physical adapters only after the earlier gates pass.

Each completed gate must include reproducible evidence and an updated status document.

