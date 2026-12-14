# 0004. A portable data layer that can be hosted in-country

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

markaz is meant for government and enterprise apps, many of them in Saudi Arabia. Personal and government data may be subject to residency and protection rules, including the Personal Data Protection Law (PDPL) and National Cybersecurity Authority controls. Hosting may therefore have to be inside the Kingdom, on government or local cloud infrastructure. That can rule out some managed services. The hosting choice for each project has not been made yet.

## Decision

- Core packages target **standard PostgreSQL** and **S3-compatible object storage** only.
- Tenant isolation and permissions are enforced inside PostgreSQL (row-level security and constraints), not only in application code. This keeps them in force on any host.
- Anything specific to one provider (for example Supabase Auth, a cloud KMS or a managed queue) sits behind a small adapter interface. It is never imported by core packages.
- Personal data is minimized, classified and maskable by design (registry items 98 and 100). The audit log is append-only (item 95).
- Before any production deployment, the hosting and compliance requirements are reviewed against the official regulations. Those texts govern, not this ADR.

## Consequences

Any project can move between a managed cloud, a local cloud and its own servers by switching adapters. In return, markaz cannot rely on vendor features that have no portable equivalent.
