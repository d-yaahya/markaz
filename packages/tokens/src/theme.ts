/**
 * A theme is every token resolved to a concrete value for one color mode.
 * The same object serves the web (via `toCss`) and native apps (directly).
 */
import {
  borderWidth,
  breakpoint,
  font,
  letterSpacing,
  motion,
  opacity,
  palette as defaultPalette,
  radius,
  size,
  space,
  zIndex,
  type ColorRef,
  type Palette,
  type ScaleName,
  type Step,
} from './primitives.ts';
import { colorRoles, shadows, type ColorRoles, type Mode, type ShadowName } from './semantic.ts';

export interface ThemeOptions {
  /** Replace whole color scales, most often `brand`. Each scale needs all 11 steps. */
  palette?: Partial<Palette> | undefined;
  /** Replace font stacks, e.g. to load a licensed Arabic typeface. */
  fontFamily?: Partial<Record<keyof typeof font.family, readonly string[]>> | undefined;
}

export interface ResolvedShadow {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  alpha: number;
}

export interface Theme {
  mode: Mode;
  palette: Palette;
  color: ColorRoles<string>;
  shadow: Record<ShadowName, ResolvedShadow[]>;
  space: typeof space;
  size: typeof size;
  radius: typeof radius;
  borderWidth: typeof borderWidth;
  font: Omit<typeof font, 'family'> & { family: Record<keyof typeof font.family, readonly string[]> };
  letterSpacing: typeof letterSpacing;
  zIndex: typeof zIndex;
  motion: typeof motion;
  opacity: typeof opacity;
  breakpoint: typeof breakpoint;
}

export function resolvePalette(options: ThemeOptions = {}): Palette {
  return { ...defaultPalette, ...options.palette };
}

export function resolveRef(pal: Palette, ref: ColorRef): string {
  if (ref === 'white') return '#ffffff';
  if (ref === 'black') return '#000000';
  const [scale, step] = ref.split('.') as [ScaleName, `${Step}`];
  return pal[scale][Number(step) as Step];
}

/** Applies `fn` to every leaf of a nested object, keeping its shape. */
export function mapLeaves(
  obj: object,
  fn: (value: unknown, path: string[]) => unknown,
  path: string[] = [],
): object {
  return Object.fromEntries(
    Object.entries(obj).map(([key, value]) => [
      key,
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? mapLeaves(value as object, fn, [...path, key])
        : fn(value, [...path, key]),
    ]),
  );
}

export function createTheme(mode: Mode = 'light', options: ThemeOptions = {}): Theme {
  const pal = resolvePalette(options);
  const resolve = (ref: unknown): string => resolveRef(pal, ref as ColorRef);
  return {
    mode,
    palette: pal,
    color: mapLeaves(colorRoles[mode], resolve) as ColorRoles<string>,
    shadow: Object.fromEntries(
      Object.entries(shadows[mode]).map(([name, layers]) => [
        name,
        layers.map((l) => ({ ...l, color: resolveRef(pal, l.color) })),
      ]),
    ) as Record<ShadowName, ResolvedShadow[]>,
    space,
    size,
    radius,
    borderWidth,
    font: { ...font, family: { ...font.family, ...options.fontFamily } },
    letterSpacing,
    zIndex,
    motion,
    opacity,
    breakpoint,
  };
}
