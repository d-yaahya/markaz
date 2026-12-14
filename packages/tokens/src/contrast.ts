/** Contrast audit: every text/background and UI/background pair the system promises. */
import { contrastRatio } from './color.ts';
import type { Theme } from './theme.ts';

export interface ContrastPair {
  fg: string;
  bg: string;
  /** 4.5 for text (WCAG 1.4.3), 3 for UI parts and focus rings (WCAG 1.4.11). */
  min: number;
}

export interface ContrastResult extends ContrastPair {
  ratio: number;
  pass: boolean;
}

const statuses = ['brand', 'success', 'warning', 'danger', 'info'] as const;

export const contrastPairs: readonly ContrastPair[] = [
  ...['primary', 'secondary', 'muted', 'link'].flatMap((t) =>
    ['canvas', 'surface', 'subtle'].map((b) => ({ fg: `text.${t}`, bg: `bg.${b}`, min: 4.5 })),
  ),
  { fg: 'text.inverse', bg: 'bg.inverse', min: 4.5 },
  ...statuses.flatMap((s) => [
    { fg: `${s}.on`, bg: `${s}.default`, min: 4.5 },
    { fg: `${s}.text`, bg: `${s}.subtle`, min: 4.5 },
    { fg: `${s}.text`, bg: 'bg.surface', min: 4.5 },
  ]),
  { fg: 'brand.on', bg: 'brand.hover', min: 4.5 },
  { fg: 'brand.default', bg: 'bg.surface', min: 3 },
  { fg: 'border.input', bg: 'bg.surface', min: 3 },
  { fg: 'border.focus', bg: 'bg.surface', min: 3 },
  { fg: 'border.focus', bg: 'bg.canvas', min: 3 },
];

export function colorAt(theme: Theme, path: string): string {
  let node: unknown = theme.color;
  for (const key of path.split('.')) node = (node as Record<string, unknown> | undefined)?.[key];
  if (typeof node !== 'string') throw new Error(`Unknown color role "${path}"`);
  return node;
}

/** Checks every promised pair. Apps should run this on their branded themes in a test. */
export function auditContrast(
  theme: Theme,
  pairs: readonly ContrastPair[] = contrastPairs,
): ContrastResult[] {
  return pairs.map((p) => {
    const ratio = Math.round(contrastRatio(colorAt(theme, p.fg), colorAt(theme, p.bg)) * 100) / 100;
    return { ...p, ratio, pass: ratio >= p.min };
  });
}
