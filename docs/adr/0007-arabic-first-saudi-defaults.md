# 0007. Arabic first, with Saudi defaults

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

Most UI kits are built left-to-right and English-first, with RTL and Arabic bolted on later. The result is mirrored icons that shouldn't be, broken number formatting and wrong calendars. Many of the apps markaz is built for serve users in Saudi Arabia.

## Decision

- These are defaults, set in one config object that any app can override. Nothing assumes them.
- The default locale is `ar-SA` and the default direction is RTL. LTR and other locales are supported and tested, but they are not the starting point.
- Layout uses logical CSS properties only.
- Dates support both the Gregorian and Umm al-Qura Hijri calendars through `Intl`.
- The default currency is SAR, and the default time zone is `Asia/Riyadh`.
- Numerals are configurable (Western or Arabic-Indic).
- Phone numbers default to the `+966` format.
- National identity integration (for example Nafath) is supported through an authentication adapter, never hard-wired.

## Consequences

Arabic apps work correctly from the start. English-first users must set a locale. Every component is tested in both directions.
