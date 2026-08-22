# Contributing

Ghost Harness is currently accepting architecture, contract, workflow, documentation, and simulator-design improvements. A project license has not yet been selected, so contributors should not assume redistribution terms; maintainers may defer substantial code contributions until licensing is resolved.

## Before contributing

Read:

- [the canonical architecture](docs/architecture/ghost-harness-canonical-architecture-v0.2.md);
- [the current project status](docs/status.md);
- [the security policy](SECURITY.md).

## Contribution rules

- Preserve the separation among AI collaboration, MCP/tool access, Ghost authorization, Host control, and local reflex safety.
- Distinguish requirements, verified facts, proposals, assumptions, and unresolved decisions.
- Keep examples simulator-only unless the contribution is explicitly a physical-readiness document.
- Do not submit credentials, private data, private telemetry, generated archives, quarantined prototypes, or unreviewed vendor output.
- Do not present illustrative YAML as an executable schema.
- Version public contracts and record compatibility consequences.
- Treat AI-generated material as an untrusted draft; disclose material AI assistance and verify the result.
- Never claim security, safety, certification, or successful execution without reproducible evidence.

## Proposing a change

1. Open or reference an issue describing the problem and affected boundary.
2. Keep each change narrowly scoped.
3. Update related architecture, status, contract, and safety documentation together.
4. Include evidence for factual or behavioral claims.
5. Submit the change for review.

When executable code is introduced, contributions must include deterministic tests for relevant failure cases and must not add live credentials, external deployment, or physical actuation by default.

## Review checklist

A change is ready for review when:

- relative links resolve;
- examples contain no secrets or personal identifiers;
- safety and authorization language remains fail-closed;
- new decisions are explicit rather than silently merged;
- readiness claims match available evidence;
- generated files and transient artifacts are excluded.

