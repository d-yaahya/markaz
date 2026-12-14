# Rules for AI coding agents

These rules apply to any AI agent (Claude Code, Copilot, Cursor, Codex and others) that changes this repository. Human contributors follow them too. When a rule and a request conflict, stop and ask.

## Before writing code

1. **Find the home.** Look the concern up in `registry/centralizations.json`. If it has a package, the code goes there and nowhere else. If the package doesn't exist yet, say so rather than writing a local copy.
2. **Read the relevant ADRs** in `docs/adr/`. Do not contradict an accepted decision. To change one, write a new ADR that supersedes it.
3. **Reuse before adding.** Search the existing packages for a helper before writing one.

## Hard rules

- **Never bypass a centralization.** No hard-coded colors, sizes, z-indexes or durations: use `@markaz/tokens`. No user-facing strings in code: use the localization catalog. No direct database or storage calls outside `@markaz/db` and `@markaz/files`. No ad-hoc error or response shapes: use the ones in `@markaz/core`.
- **RTL first.** Use logical CSS properties (`margin-inline-start`, `inset-inline-end`, `padding-block`), never `left`/`right` for layout.
- **Accessible.** Semantic HTML, visible focus, labels on every input, 4.5:1 text contrast, 44px minimum touch targets.
- **Portable.** Standard PostgreSQL and S3-compatible storage only in core packages. A vendor-specific feature lives behind an adapter (ADR-0004).
- **No secrets, ever.** No keys, tokens, passwords or real personal data in code, tests, fixtures or docs. Use `.env` (ignored) and `.env.example` (committed, empty values).
- **No real organizations.** Demo data and examples use invented names, never real agencies, companies, people or logos.
- **Dependencies need a reason.** Follow `docs/conventions/dependencies.md`. A new runtime dependency gets a line in the PR description saying why, and a wrapper so apps never import it directly.
- **Strict TypeScript.** No `any`, no `@ts-ignore`, no non-null `!` to silence errors. Fix the type.
- **Named exports only.** No default exports, except config files that require them.

## Every change

- Add or update tests next to the code (`*.test.ts`).
- Update the item's `status` in `registry/centralizations.json` and run `npm run registry`.
- Add a changeset (`npm run changeset`) when a package's public behavior changes.
- Run `npm run check` and make it pass before calling the work done. Report failures honestly.
- Keep changes focused: one concern per commit, messages in the form described in `docs/conventions/git.md`.
