/**
 * Primitive tokens: raw values with no meaning attached.
 *
 * Apps never use primitives directly. They use the semantic tokens in
 * `semantic.ts`, which point at primitives. Sizes are unitless numbers
 * (CSS pixels on the web, density-independent points on native).
 */

export const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Step = (typeof steps)[number];
export type ColorScale = Readonly<Record<Step, string>>;

/** Neutral default palette. Apps rebrand by passing their own `brand` scale to `createTheme`. */
export const palette = {
  gray: {
    50: '#f7f8fa',
    100: '#eef0f3',
    200: '#dde1e7',
    300: '#c3c9d2',
    400: '#9aa3b0',
    500: '#6f7987',
    600: '#535c69',
    700: '#3f4752',
    800: '#2a3039',
    900: '#1a1f26',
    950: '#0f1318',
  },
  brand: {
    50: '#eef6fb',
    100: '#d6eaf5',
    200: '#add4ea',
    300: '#7cb8da',
    400: '#4797c4',
    500: '#247aab',
    600: '#1a638f',
    700: '#164f73',
    800: '#143f5c',
    900: '#12324a',
    950: '#0b1f2f',
  },
  green: {
    50: '#effaf3',
    100: '#d7f2e0',
    200: '#ace3c1',
    300: '#76cd9b',
    400: '#3fb072',
    500: '#1f9157',
    600: '#157545',
    700: '#135d39',
    800: '#124a2f',
    900: '#0f3d27',
    950: '#072216',
  },
  amber: {
    50: '#fff8eb',
    100: '#ffedc7',
    200: '#ffd98a',
    300: '#ffc04d',
    400: '#f5a524',
    500: '#d98a0b',
    600: '#b06a06',
    700: '#8a5009',
    800: '#6e400d',
    900: '#5b350f',
    950: '#341b04',
  },
  red: {
    50: '#fef2f2',
    100: '#fde0e0',
    200: '#fbc5c5',
    300: '#f69c9c',
    400: '#ee6666',
    500: '#dc3b3b',
    600: '#bd2828',
    700: '#9b2121',
    800: '#801f1f',
    900: '#6a1f1f',
    950: '#3a0c0c',
  },
  blue: {
    50: '#eff5ff',
    100: '#dbe8fe',
    200: '#bfd6fe',
    300: '#93bbfd',
    400: '#6098fa',
    500: '#3b76f6',
    600: '#2559eb',
    700: '#1d46d8',
    800: '#1e3aaf',
    900: '#1e368a',
    950: '#172354',
  },
} as const satisfies Record<string, ColorScale>;

export type Palette = { readonly [K in keyof typeof palette]: ColorScale };
export type ScaleName = keyof Palette;

/** A reference to a palette color, e.g. `gray.900`, or pure white/black. */
export type ColorRef = `${ScaleName}.${Step}` | 'white' | 'black';

/** 4px grid. Keys are multiples of 4px, so `space[4]` is 16. */
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
} as const;

export const size = {
  /** Minimum touch target (WCAG 2.5.5 / platform guidelines). */
  touchTarget: 44,
  control: { md: 44, lg: 52 },
  icon: { sm: 16, md: 20, lg: 24, xl: 32 },
  container: { sm: 640, md: 768, lg: 1024, xl: 1280 },
} as const;

export const radius = { none: 0, sm: 4, md: 8, lg: 12, xl: 16, full: 9999 } as const;

export const borderWidth = { none: 0, thin: 1, thick: 2, focus: 2 } as const;

export const font = {
  family: {
    /** System fonts with good Arabic coverage on every major platform. */
    sans: ['system-ui', '"Segoe UI"', '"Noto Sans Arabic"', '"Geeza Pro"', 'Tahoma', 'sans-serif'],
    mono: ['ui-monospace', '"Cascadia Mono"', 'Menlo', 'Consolas', 'monospace'],
  },
  size: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48 },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
  /** Arabic script needs more vertical room than Latin; `normal` is tuned for it. */
  lineHeight: { tight: 1.3, normal: 1.6, relaxed: 1.8 },
} as const;

/**
 * Only `none` exists on purpose: letter spacing breaks the joins between
 * Arabic letters. Latin-only contexts may opt in locally.
 */
export const letterSpacing = { none: 0 } as const;

export const zIndex = {
  base: 0,
  raised: 10,
  dropdown: 1000,
  sticky: 1100,
  overlay: 1300,
  modal: 1400,
  popover: 1500,
  toast: 1600,
  tooltip: 1700,
} as const;

/** Durations in milliseconds; easings as cubic-bezier control points. */
export const motion = {
  duration: { instant: 0, fast: 120, normal: 200, slow: 320 },
  easing: {
    standard: [0.2, 0, 0, 1],
    enter: [0, 0, 0, 1],
    exit: [0.3, 0, 1, 1],
  },
} as const satisfies {
  duration: Record<string, number>;
  easing: Record<string, readonly [number, number, number, number]>;
};

export const opacity = { disabled: 0.45, scrim: 0.56, hover: 0.08, pressed: 0.12 } as const;

/** Minimum viewport widths, mobile first. */
export const breakpoint = { sm: 480, md: 768, lg: 1024, xl: 1280 } as const;
