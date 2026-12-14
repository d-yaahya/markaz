# 0006. Wrap proven libraries instead of reinventing them

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Many centralizations, such as charts, maps, validation, tables, queues, logging and tracing, are already solved well by mature open-source libraries. Rebuilding them would cost years. Exposing them directly, however, couples every app to that library.

## Decision

- Items of type `wrap` use a proven library behind a markaz API.
- Apps import the markaz API, never the library directly. Lint rules enforce this once each wrapper exists.
- A library qualifies when it is actively maintained, permissively licensed (MIT, Apache-2.0, BSD or ISC), widely used, and supports RTL and accessibility where those apply.
- Each wrapped library is chosen in its own short ADR.

## Consequences

Libraries can be upgraded or replaced in one place. The wrapper takes some design effort and must not become a leaky copy of the library's whole API.
