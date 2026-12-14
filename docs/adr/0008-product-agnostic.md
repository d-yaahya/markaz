# 0008. markaz is product-agnostic

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

markaz exists to be reused across many projects and by anyone on GitHub. A foundation shaped around its first app becomes hard to use anywhere else: its names, defaults and engines carry that app's assumptions.

## Decision

- markaz contains no product names, product vocabulary or product-specific logic, in code, tests, examples or docs.
- Product logic (for example projects, contracts, inspections or finance for a given app) lives in that product's own repository and is built on markaz's generic engines.
- Engines are generic. A product's "complaint" is a markaz _ticket_; its "inspection" is a _field form_; its "risk score" is a _rules & scoring_ evaluation.
- The design tokens ship a neutral default theme. Each app supplies its own brand through theming; no app's brand is the default.
- Apps consume markaz as a dependency. They never fork or edit it. A need that markaz can't meet becomes an issue or a pull request with a generic design.

## Consequences

markaz stays usable for unrelated projects. The first apps take a little more work, because they define their domain on top of generic engines instead of finding it ready-made.
