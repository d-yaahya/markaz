# Privacy by design

markaz is built for apps that hold personal and government data, so privacy is built into the foundation rather than added per app. This page lists what markaz provides and what each app still has to do. It is engineering guidance, not legal advice: check the applicable law (in Saudi Arabia, the Personal Data Protection Law and its regulations) with your legal team.

## What markaz provides

| Concern                        | How                                                                                                                 | Where                                                        |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Know what you hold             | Every column has a classification: `public`, `internal`, `personal` or `sensitive`. The data dictionary lists them. | `defineTable`, `toDictionary` in `@markaz/db`                |
| Collect less                   | National IDs are stored as hashes (`users.national_id_hash`), never in clear text.                                  | `@markaz/auth/server` schema                                 |
| Show less                      | Masking for names, phones, emails and IDs in UIs, logs and exports.                                                 | `maskName`, `maskPhone`, `maskEmail`, `maskNationalId`       |
| Log less                       | Secrets and sensitive keys are redacted from audit entries and logs.                                                | `redact`, `createAuditEntry`, `@markaz/observability` logger |
| Keep it separate               | Row-level security isolates each organization's data in the database itself.                                        | `toDDL`, `withTenant`                                        |
| Keep it only as long as needed | Archive old rows and anonymize personal columns after the retention period.                                         | `archiveOlderThan`, `anonymizeOlderThan`                     |
| Prove who did what             | Append-only, hash-chained audit log.                                                                                | `appendAudit`, `verifyTenantAudit`                           |
| Keep it in-country             | Portable PostgreSQL and S3-compatible storage; no vendor lock-in.                                                   | ADR-0004                                                     |

## What each app must do

1. **Purpose and notice.** State why each personal field is collected, in plain Arabic and English, at the point of collection.
2. **Consent where required.** Record consent, with version and time, for anything beyond what the service strictly needs (for example analytics). `@markaz/observability` event tracking respects a consent flag.
3. **Retention periods.** Set one per table and schedule the lifecycle jobs.
4. **Data subject requests.** Provide export (`toCsv`) and correction or deletion flows, and log them in the audit log.
5. **Breach response.** Know who to notify and how fast; monitoring alerts are in `@markaz/observability`.
6. **Hosting.** Confirm where data and backups live before go-live.
