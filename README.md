# Ghost Harness

Ghost Harness is a proposed account-, provider-, and hardware-agnostic architecture for exposing governed semantic capabilities to AI systems.

> **AI proposes. Policy authorizes. Ghost coordinates. Local controls enforce declared bounds and fail-safe transitions. Hardware acts.**

> **Availability is not authority. CAN DO is not MAY DO.**

## Current state

This repository currently contains:

- the proposed canonical architecture;
- a machine-readable architecture manifest schema and example;
- semantic contract examples and safety invariants;
- a general Ghost Harness workflow skill;
- an AI-to-AI coordination workflow skill.

- a simulator-only Phase 1 runtime under [`implementation/`](implementation/) (Version 2).

It does **not** contain an MCP server, connector, plugin, app, website, firmware, or hardware integration, and neither listener in the implementation is authenticated. Nothing in this repository authorizes live-device operation.

An earlier external prototype is deliberately excluded because it did not meet the project's publication and independent-verification bar. The `implementation/` tree is separate from that prototype: it has passed a documented security and accuracy audit, and its remaining known findings are listed in [`implementation/CHANGELOG-v2.md`](implementation/CHANGELOG-v2.md).

See [project status](docs/status.md) for the current readiness boundary and next gates.

## Repository map

- [Canonical architecture](docs/architecture/ghost-harness-canonical-architecture-v0.2.md)
- [Architecture JSON Schema](schemas/architecture/v0.2/ghost-harness-architecture.schema.json)
- [Architecture manifest example](schemas/architecture/v0.2/ghost-harness-architecture.example.json)
- [Ghost Harness workflow skill](.agents/skills/ghost-harness-workflow/SKILL.md)
- [Ghost Harness AI2AI skill](.agents/skills/ghost-harness-ai2ai/SKILL.md)
- [Phase 1 implementation (Version 2)](implementation/)
- [Version 2 changelog and open findings](implementation/CHANGELOG-v2.md)
- [Security policy](SECURITY.md)
- [Contributing](CONTRIBUTING.md)

## Core boundaries

```text
AI or agent
  -> provider-protocol adapter
  -> identity and authorization boundary
  -> Ghost Core
  -> Host Agent and device adapter
  -> simulator or resource

hazardous actuation only:
  device adapter -> independent local safety chain -> actuator
```

AI collaboration liveness, Core-to-Host leases, and local reflex watchdogs are distinct mechanisms. An AI heartbeat must never keep hardware armed.

Repository-local skills provide workflow guidance only. Discovering or activating a skill grants no account, resource, network, or hardware authority.

## Development sequence

1. Versioned contracts and architecture decisions.
2. Deterministic simulator-only vertical slice.
3. Independent security and failure-behavior review.
4. Provider and MCP adapters.
5. Optional local operator interface.
6. Separately authorized physical-readiness work.

No later phase inherits authorization from an earlier phase.

## Safety

Do not connect these materials to energized hardware or consequential accounts without separate, explicit authorization and a device-specific safety assessment. See [SECURITY.md](SECURITY.md) before testing integrations.

## License

No license has been selected yet. Do not assume permission to copy, modify, or redistribute this material beyond rights provided by the hosting platform and applicable law.

