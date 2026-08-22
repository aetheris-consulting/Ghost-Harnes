# Ghost Harness Architecture Manifest v0.2

This directory contains:

- `ghost-harness-architecture.schema.json` — JSON Schema Draft 2020-12 structure for a proposal-only architecture manifest;
- `ghost-harness-architecture.example.json` — a manifest describing the current proposed architecture.

Validation confirms structural conformance only. It does not establish that components exist, references resolve, controls work, tests pass, or any physical action is authorized.

JSON Schema cannot enforce every graph relationship in this manifest. CI should additionally verify that component and layer references resolve, identifiers are unique, and build-phase sequence values are unique and ordered.

