# 0005. A single registry of centralizations, enforced by tooling

- **Status:** Accepted, amended by [0008](0008-product-agnostic.md)
- **Date:** 2026-12-14

## Context

A centralization only helps if everyone uses it. Over time, and with many contributors and AI agents, local copies creep in: a hard-coded color, an ad-hoc fetch wrapper, a second date formatter.

## Decision

- `registry/centralizations.json` lists every centralization, each with a type (`build`, `wrap` or `config`), an owning package and a status. It is the single source of truth.
- `docs/centralizations.md` is generated from it, and CI fails if the two differ.
- As each package lands, it ships lint rules or CI checks that block bypassing it, such as forbidding color literals outside `@markaz/tokens`.
- The registry holds only reusable items. Product-specific logic is out of scope (ADR-0008).

## Consequences

Progress is visible at a glance, and "where does this go?" has one answer. Adding a centralization means editing the registry, which keeps the list honest.
