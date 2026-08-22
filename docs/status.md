# Project Status

**Current readiness:** architecture, machine-readable architecture manifest, and workflow artifacts only  
**Implementation status:** no accepted runtime  
**Hardware status:** no authorized integration  
**Publication baseline:** 2026-08-21

## Available

- Ghost Harness Canonical Architecture v0.2
- architecture-manifest JSON Schema and example
- semantic contract examples
- architecture and safety invariants
- simulator acceptance criteria
- Ghost Harness workflow skill
- Ghost Harness AI2AI coordination skill

## Not available

- executable Ghost Core or Host Agent
- simulator implementation
- executable command-contract schemas
- MCP server or connector
- ChatGPT app or plugin
- website or operator console
- live provider adapters
- firmware or device adapters
- deployment configuration
- production security or safety certification

An earlier external prototype is excluded because it did not pass the required publication and independent-verification gates.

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

