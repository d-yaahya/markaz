# 0003. Strict TypeScript, run natively by Node.js

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

A foundation's types are part of its public contract, and loose types leak bugs into every app. Node.js 22.18 and later can run TypeScript files directly by stripping the types, which removes the need for a separate runner in tools and scripts.

## Decision

- All code is TypeScript with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` enabled, and is linted with `typescript-eslint`'s strict type-checked rules.
- Code uses only erasable syntax (`erasableSyntaxOnly`): no enums, no namespaces, and no parameter properties. This lets Node run it directly.
- Relative imports include the `.ts` extension.
- The minimum Node.js version is 22.18.

## Consequences

Tools run with plain `node`, with no extra dependency. Instead of enums, code uses `as const` objects and union types. Some patterns take a little more typing in exchange for fewer runtime surprises.
