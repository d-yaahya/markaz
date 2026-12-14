# 0002. One repository, many packages, npm workspaces

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

The centralizations fall into a dozen areas: tokens, web UI, native UI, core, database, auth, files, engines, observability, mobile and tooling. Apps need different subsets. A simple public site needs tokens and UI, while a back office needs everything. The packages also depend on each other and must change together.

## Decision

- Keep one repository with one package per area under `packages/`, published under the `@markaz` scope.
- Use npm workspaces, which ship with Node.js, rather than adding pnpm, Yarn or a build orchestrator.
- Packages stay ESM-only.
- During development, packages export their TypeScript source. A build step that emits JavaScript and type declarations is added before the first npm release, in its own ADR.

## Consequences

Cross-package changes land in one pull request, and apps install only what they use. If install or build times grow, a task runner such as Turborepo can be added later without restructuring.
