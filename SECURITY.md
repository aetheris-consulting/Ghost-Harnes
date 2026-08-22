# Security Policy

## Current scope

Ghost Harness is presently an architecture and workflow repository. It does not provide a supported runtime, MCP server, connector, plugin, deployment, or hardware controller.

Only material committed to the default branch is considered current. External prototypes, generated archives, and unpublished experiments are unsupported.

## Reporting a concern

Use GitHub private vulnerability reporting if it is enabled for this repository.

If private reporting is unavailable, open a minimal issue requesting a private contact channel. Do not include exploit details, credentials, private telemetry, personal information, or other sensitive material in a public issue.

No response-time or remediation SLA is established yet.

## Safe research expectations

Do not:

- test against hardware, accounts, networks, or services without explicit authorization;
- energize actuators or bypass local safety controls;
- upload credentials, private keys, access tokens, private telemetry, or proprietary source material;
- treat documentation, skills, discovery, connectivity, or liveness as authorization;
- publish an exploit before maintainers have had a reasonable opportunity to assess it.

Use isolated, loopback-only simulation and synthetic data wherever possible.

## Security invariants

Reports are especially valuable when they identify a violation of these boundaries:

- provider and account details must remain outside Ghost Core;
- consequential commands require attributable, scoped, expiring authority;
- authorization must be revalidated at dispatch;
- replayed, stale, malformed, revoked, or out-of-envelope commands must fail closed;
- AI-to-AI leases must not control physical watchdogs;
- hazardous actuation requires an independent local safety chain;
- late or fenced workers must not mutate canonical state;
- imported experience must not transfer credentials or authority.

## Physical safety

This repository is not a safety certification or an authorization to operate hardware. Suspected physical-safety defects should be reported privately and reproduced only in simulation unless a separate, documented test authorization exists.

