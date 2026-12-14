# @markaz/mobile

Logic shared by the Android and iOS apps and the server, independent of the mobile framework ([ADR-0009](../../docs/adr/0009-platform-agnostic-core.md)). Platform features plug in through small adapters, so the same code runs under React Native, Expo or anything else.

| Module          | What it does                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `version`       | `checkVersion` / `enforceVersion`: current, update available, or update required (too old or blocked build).                          |
| `deeplinks`     | `createDeepLinks`: resolve `myapp://…` and `https://…` links to screens, build shareable links; well-known files for iOS and Android. |
| `push`          | Device registration checks, one `PushMessage` mapped to APNs and FCM, payload size.                                                   |
| `permissions`   | `ensurePermission`: explain, ask once, send to settings when blocked.                                                                 |
| `app-lock`      | Session tokens in `SecureStorage`, lock after time in background, biometric unlock.                                                   |
| `offline-queue` | Keep actions taken offline and send them in order when back online.                                                                   |

The app shell and native UI components wait for the mobile framework decision.
