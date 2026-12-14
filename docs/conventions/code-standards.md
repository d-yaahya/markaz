# Code standards

Formatting is automatic (Prettier) and style is enforced by ESLint. This page covers what tools cannot decide.

- **Small modules, clear names.** A file does one thing. If you need "and" to describe it, split it.
- **Pure where possible.** Keep logic in pure functions and push I/O to the edges. Pure code is easy to test and to reuse.
- **Errors are values at boundaries.** Inside a package, throw typed errors. At API boundaries, return the standard response shape from `@markaz/core`.
- **No magic values.** Numbers and strings with meaning become named constants, tokens or catalog entries.
- **Comments say why, not what.** Public exports get a one-line TSDoc summary.
- **Tests sit next to code** as `name.test.ts`. They cover behavior, not implementation details. Every bug fix comes with a test that would have caught it.
- **Public API is deliberate.** Each package exports only from `src/index.ts`. Anything else is internal and may change without notice.
