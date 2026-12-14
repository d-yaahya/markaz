# Naming

| Thing                      | Style                                             | Example                             |
| -------------------------- | ------------------------------------------------- | ----------------------------------- |
| Package                    | kebab-case, `@markaz` scope                       | `@markaz/data-table`                |
| File and folder            | kebab-case                                        | `date-format.ts`, `audit-log/`      |
| Test file                  | same name + `.test.ts`                            | `date-format.test.ts`               |
| Variable, function         | camelCase, verbs for functions                    | `formatHijri`, `canApprove`         |
| Type, interface, component | PascalCase                                        | `AuditEntry`, `DataTable`           |
| Constant                   | camelCase, or UPPER_SNAKE for true constants      | `defaultLocale`, `MAX_UPLOAD_BYTES` |
| Boolean                    | `is`/`has`/`can`/`should` prefix                  | `isArchived`, `canEdit`             |
| Design token               | dot path by category                              | `color.text.muted`, `space.4`       |
| CSS custom property        | `--mk-` prefix + token path                       | `--mk-color-text-muted`             |
| Permission                 | `resource.action`                                 | `report.approve`, `project.read`    |
| Database table and column  | snake_case, plural tables                         | `audit_entries.created_at`          |
| Event                      | `resource.past_tense`                             | `report.submitted`                  |
| Environment variable       | UPPER_SNAKE, `MARKAZ_` prefix for markaz settings | `MARKAZ_LOG_LEVEL`                  |

Code, identifiers and comments are in English. User-facing text lives in localization catalogs in each supported language.
