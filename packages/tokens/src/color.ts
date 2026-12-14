/** Small, dependency-free color math used by themes, CSS output and contrast checks. */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function hexToRgb(hex: string): Rgb {
  const match = HEX.exec(hex);
  if (!match?.[1]) throw new Error(`Not a hex color: "${hex}"`);
  const h = match[1].length === 3 ? match[1].replace(/./g, (c) => c + c) : match[1];
  const n = Number.parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** CSS Color 4 space-separated syntax, e.g. `rgb(15 19 24 / 0.06)`. */
export function rgbCss(hex: string, alpha = 1): string {
  const { r, g, b } = hexToRgb(hex);
  return alpha === 1
    ? `rgb(${String(r)} ${String(g)} ${String(b)})`
    : `rgb(${String(r)} ${String(g)} ${String(b)} / ${String(alpha)})`;
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance. */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x contrast ratio between two opaque colors, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
