# @markaz/tokens

Design tokens for web and native apps: one source of truth, a neutral default theme, light and dark modes, and a contrast audit that fails the build when text becomes hard to read.

Covers registry items 1–7 and 9–15: colors, typography, sizes, spacing, radii, borders, shadows, z-index, motion, opacity, breakpoints, themes, brand and the reference. The full list of tokens is in [REFERENCE.md](REFERENCE.md).

## Two layers

- **Primitives** (`palette`, `space`, `radius`, …) are raw values. Apps don't use them directly.
- **Semantic roles** (`color.text.primary`, `color.danger.subtle`, …) say what a value is for. They point at primitives and change with the color mode. **Use these.**

## Web

```css
@import '@markaz/tokens/tokens.css';

.card {
  background: var(--mk-color-bg-surface);
  color: var(--mk-color-text-primary);
  padding-block: var(--mk-space-4);
  padding-inline: var(--mk-space-5);
  border-radius: var(--mk-radius-lg);
  box-shadow: var(--mk-shadow-md);
}
```

The CSS follows the OS light/dark setting. To force a mode, set `data-theme="light"` or `data-theme="dark"` on `<html>` or on any element. Motion durations drop to `0ms` when the user prefers reduced motion.

## Native (React Native) and JavaScript

```ts
import { createTheme } from '@markaz/tokens';

const theme = createTheme('dark');
theme.color.text.primary; // '#f7f8fa'
theme.space[4]; // 16
theme.motion.easing.standard; // [0.2, 0, 0, 1] → Easing.bezier(...)
```

Values are plain numbers and hex strings, so they work anywhere.

## Your brand

Pass your own scale (all 11 steps, 50–950) and check it in a test:

```ts
import { auditContrast, createTheme, modes, toCss } from '@markaz/tokens';

const options = {
  palette: { brand: myBrandScale },
  fontFamily: { sans: ['"My Arabic"', 'system-ui', 'sans-serif'] },
};

for (const mode of modes) {
  expect(auditContrast(createTheme(mode, options)).filter((r) => !r.pass)).toEqual([]);
}

writeFileSync('theme.css', toCss(options)); // at build time
```

## Design tools

`@markaz/tokens/tokens.light.json` and `tokens.dark.json` follow the W3C Design Tokens format (2025.10), which Figma plugins and token pipelines can import.

## Rules

- No color, size, radius, shadow, z-index or duration literals outside this package. Lint enforces it.
- No letter spacing in Arabic text; it breaks the joins between letters.
- Change a token here, then run `npm run generate -w @markaz/tokens`. CI fails if the generated files are stale or any contrast pair fails.
