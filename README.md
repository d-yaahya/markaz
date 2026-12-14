# markaz

**[العربية](README.ar.md)**

An open-source foundation for Arabic-first, multi-tenant government and enterprise apps: web today, Android and iOS next.

markaz is independent of any one product. Apps install its packages; markaz knows nothing about them.

_Markaz_ (مركز) means "center" in Arabic. The project gathers the things every serious app needs into one place, so that each app does not rebuild them. This includes design tokens, UI components, layout, API conventions, database patterns, permissions, audit, files, localization and observability. Each of these has exactly one home in markaz, and apps use that home instead of writing their own.

> **Status: early.** All web and logic packages below have a first version with tests. Native UI and the mobile app shell wait for the mobile framework decision, and hosting and database choices are still open. Nothing is published to npm yet. See every component live in the [gallery](https://d-yaahya.github.io/markaz/).

## Principles

1. **One home per concern.** The full list of centralizations, with the package that owns each one, is in [docs/centralizations.md](docs/centralizations.md).
2. **Enforced, not suggested.** Lint rules and CI checks stop code from bypassing a centralization, for example a hard-coded color or a direct database call.
3. **Wrap, don't reinvent.** Where a proven library exists, markaz puts a stable API in front of it, so swapping the library later does not touch apps.
4. **Arabic and RTL first.** Right-to-left layout, Arabic text, the Hijri calendar and SAR currency are defaults, not add-ons. LTR and other locales work too.
5. **Portable and sovereign.** Everything runs on standard PostgreSQL and S3-compatible storage, so it can be hosted in-country. No feature depends on one vendor. See [ADR-0004](docs/adr/0004-portable-data-layer.md).
6. **Web and mobile from one core.** Logic packages are platform-agnostic, so web apps and native Android and iOS apps share the same tokens, types, validation, permissions and API client. See [ADR-0009](docs/adr/0009-platform-agnostic-core.md).
7. **Accessible by default.** Components meet WCAG 2.2 AA: 4.5:1 text contrast and 44px touch targets.

## Packages

| Package                 | Owns                                                                                | Status                                        |
| ----------------------- | ----------------------------------------------------------------------------------- | --------------------------------------------- |
| `@markaz/tokens`        | Colors, type, spacing, radii, shadows, motion, breakpoints, themes                  | Ready (0.0.0)                                 |
| `@markaz/ui`            | Web components, layout, RTL, accessibility                                          | Ready (0.0.0)                                 |
| `@markaz/ui-native`     | The same components for Android and iOS                                             | Waits on the mobile framework choice          |
| `@markaz/core`          | API client and server conventions, errors, validation, i18n, formatting, config     | Ready (0.0.0)                                 |
| `@markaz/db`            | Schema conventions, migrations, soft delete, IDs, import and export                 | Ready (0.0.0)                                 |
| `@markaz/auth`          | Authentication, multi-tenancy, roles, permissions, audit log                        | Ready (0.0.0)                                 |
| `@markaz/files`         | Upload, storage, image processing, validation                                       | Ready (0.0.0)                                 |
| `@markaz/engines`       | Workflow, approvals, state machines, notifications, escalation, QR, geo, AI gateway | Ready (0.0.0)                                 |
| `@markaz/observability` | Logging, tracing, health checks, metrics                                            | Ready (0.0.0)                                 |
| `@markaz/mobile`        | App shell, push, deep links, secure storage, biometrics, forced updates             | Logic ready; app shell waits on the framework |
| `@markaz/testing`       | Seeded Arabic mock data in valid Saudi formats, fixture factories                   | Ready (0.0.0)                                 |

## Getting started

Requires Node.js 22.18 or later. Node runs the TypeScript tools directly, with no build step.

```sh
npm install
npm run check        # format, lint, typecheck, tests, registry
npm run new:package -- data-table "Sortable, filterable tables."
```

## Documentation

- [Centralizations](docs/centralizations.md): every item and where each one lives
- [Architecture decisions](docs/adr/): why things are the way they are
- [Conventions](docs/conventions/): code standards, naming, dependencies, git
- [AGENTS.md](AGENTS.md): rules for AI coding agents working in this repo
- [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md)

## License

[MIT](LICENSE)
