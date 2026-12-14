# 0009. A platform-agnostic core for web, Android and iOS

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Apps built on markaz will need native Android and iOS apps as well as web apps. If the core assumes a browser or Node.js, mobile apps must duplicate logic, which is the opposite of centralizing. The mobile framework is not chosen yet. React Native with Expo is the leading option because it shares TypeScript with the web, but it needs its own ADR.

## Decision

- **Layers.** Packages fall into three layers:
  - _Logic_ packages (`tokens` source, `core`, `auth` client rules, `engines` rules) are pure TypeScript with no DOM, no Node built-ins and no platform globals.
  - _Platform_ packages (`ui` for web, `ui-native` and `mobile` for Android and iOS) depend on logic, never the reverse.
  - _Server_ packages (`db`, server parts of `auth`, `files`, `observability`) run only on the server.
- **Enforced.** Logic packages may use the web-standard APIs that browsers, Node.js and React Native share (`fetch`, `URL`, `Request`, `Response`, `crypto`, `TextEncoder`). Their tsconfig has `types: []`, so `node:*` imports fail the typecheck, and a lint rule forbids browser-only globals (`window`, `document`, `localStorage` and similar). Platform packages opt in to Node or the DOM explicitly.
- **Adapters.** Storage, secure storage, network status, crypto and notifications are interfaces in `core`, with web, server and native implementations.
- **Tokens are data.** Tokens are authored once as typed TypeScript objects with no platform code. They are exported to CSS custom properties for the web, used directly as typed objects on native, and exported as JSON in the W3C Design Tokens format for design tools. Sizes are unitless numbers; each platform converts them.
- **API first.** Mobile apps reach data only through the versioned API (item 51), with token-based auth that does not rely on browser cookies. The API never assumes a browser.
- **Offline-aware.** Item 161 (offline sync) and the field engines assume intermittent connectivity from the start.

## Consequences

Web and mobile share tokens, types, validation, permission checks, the API client and i18n, so a fix lands once. The cost is discipline: no reaching for `window` in logic packages, and an adapter for each platform capability.
