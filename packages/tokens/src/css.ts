/**
 * CSS output. Semantic colors point at palette variables, so an app can
 * rebrand either by passing a palette to `toCss` (preferred, contrast-checked)
 * or by overriding `--mk-palette-brand-*` in its own stylesheet.
 */
import { rgbCss } from './color.ts';
import { steps, type ColorRef } from './primitives.ts';
import { colorRoles, type Mode } from './semantic.ts';
import { createTheme, mapLeaves, resolvePalette, type ResolvedShadow, type ThemeOptions } from './theme.ts';

export const PREFIX = 'mk';

export function kebab(s: string): string {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/\./g, '-')
    .toLowerCase();
}

export function cssVar(...path: (string | number)[]): string {
  return `--${PREFIX}-${path.map((p) => kebab(String(p))).join('-')}`;
}

function rem(px: number): string {
  return px === 0 ? '0' : `${String(px / 16)}rem`;
}

function refVar(ref: ColorRef): string {
  if (ref === 'white') return '#ffffff';
  if (ref === 'black') return '#000000';
  const [scale, step] = ref.split('.') as [string, string];
  return `var(${cssVar('palette', scale, step)})`;
}

function shadowCss(layers: readonly ResolvedShadow[]): string {
  return layers
    .map(
      (l) =>
        `${String(l.x)}px ${String(l.y)}px ${String(l.blur)}px ${String(l.spread)}px ${rgbCss(l.color, l.alpha)}`,
    )
    .join(', ');
}

function block(selector: string, decls: [string, string][], indent = ''): string {
  const body = decls.map(([k, v]) => `${indent}  ${k}: ${v};`).join('\n');
  return `${indent}${selector} {\n${body}\n${indent}}`;
}

function flatDecls(obj: object, prefix: string, fmt: (v: unknown) => string): [string, string][] {
  const out: [string, string][] = [];
  mapLeaves(obj, (value, path) => {
    out.push([cssVar(prefix, ...path), fmt(value)]);
    return value;
  });
  return out;
}

function modeDecls(mode: Mode, options: ThemeOptions): [string, string][] {
  const theme = createTheme(mode, options);
  return [
    ...flatDecls(colorRoles[mode], 'color', (v) => refVar(v as ColorRef)),
    ...Object.entries(theme.shadow).map(([name, layers]): [string, string] => [
      cssVar('shadow', name),
      shadowCss(layers),
    ]),
    ['color-scheme', mode],
  ];
}

export interface CssOptions extends ThemeOptions {
  /** Selector for the default (light) tokens. Default `:root`. */
  root?: string | undefined;
}

/**
 * Light by default, dark when the OS prefers it, and either one forced with
 * `data-theme="light"` or `data-theme="dark"` on any element.
 */
export function toCss(options: CssOptions = {}): string {
  const root = options.root ?? ':root';
  const theme = createTheme('light', options);
  const pal = resolvePalette(options);

  const base: [string, string][] = [
    ...Object.entries(pal).flatMap(([scale, values]) =>
      steps.map((step): [string, string] => [cssVar('palette', scale, step), values[step]]),
    ),
    ...flatDecls(theme.space, 'space', (v) => rem(v as number)),
    ...flatDecls(theme.size, 'size', (v) => rem(v as number)),
    ...flatDecls(theme.radius, 'radius', (v) => ((v as number) >= 9999 ? '9999px' : rem(v as number))),
    ...flatDecls(theme.borderWidth, 'border-width', (v) => `${String(v)}px`),
    ...Object.entries(theme.font.family).map(([k, v]): [string, string] => [
      cssVar('font-family', k),
      v.join(', '),
    ]),
    ...flatDecls(theme.font.size, 'font-size', (v) => rem(v as number)),
    ...flatDecls(theme.font.weight, 'font-weight', String),
    ...flatDecls(theme.font.lineHeight, 'line-height', String),
    ...flatDecls(theme.letterSpacing, 'letter-spacing', (v) => (v === 0 ? '0' : `${String(v)}em`)),
    ...flatDecls(theme.zIndex, 'z-index', String),
    ...flatDecls(theme.motion.duration, 'duration', (v) => `${String(v)}ms`),
    ...Object.entries(theme.motion.easing).map(([k, v]): [string, string] => [
      cssVar('easing', k),
      `cubic-bezier(${v.join(', ')})`,
    ]),
    ...flatDecls(theme.opacity, 'opacity', String),
    ...flatDecls(theme.breakpoint, 'breakpoint', (v) => `${String(v)}px`),
  ];

  const dark = modeDecls('dark', options);
  const reduced = Object.keys(theme.motion.duration).map((k): [string, string] => [
    cssVar('duration', k),
    '0ms',
  ]);

  return [
    '/* @markaz/tokens. Generated; do not edit. Media queries cannot read custom properties:',
    `   breakpoints are ${Object.entries(theme.breakpoint)
      .map(([k, v]) => `${k} ${String(v)}px`)
      .join(', ')}. */`,
    '',
    block(root, [...base, ...modeDecls('light', options)]),
    '',
    '@media (prefers-color-scheme: dark) {',
    block(`${root}:not([data-theme='light'])`, dark, '  '),
    '}',
    '',
    block("[data-theme='light']", modeDecls('light', options)),
    '',
    block("[data-theme='dark']", dark),
    '',
    '@media (prefers-reduced-motion: reduce) {',
    block(root, reduced, '  '),
    '}',
    '',
  ].join('\n');
}
