# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

markaz is a foundation that other projects build on for years. Its contributors include people and AI agents who were not present when a choice was made. Without a written record, settled questions get reopened and changes break assumptions nobody remembers.

## Decision

Every significant technical decision is recorded as a short Architecture Decision Record in `docs/adr/`, numbered in sequence, using `0000-template.md`. Accepted records are never edited in substance. A changed decision gets a new record that supersedes the old one.

## Consequences

Decisions take a few minutes longer. In exchange, reviewers and agents can check a change against the record, and new contributors can learn why the code looks the way it does.
