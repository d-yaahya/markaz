import { describe, expect, it } from 'vitest';
import { contrastRatio, hexToRgb, rgbCss } from './color.ts';

describe('color', () => {
  it('parses 3- and 6-digit hex', () => {
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#1A638F')).toEqual({ r: 26, g: 99, b: 143 });
    expect(() => hexToRgb('red')).toThrow(/hex/);
  });

  it('matches known WCAG contrast ratios', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  it('formats CSS Color 4 rgb()', () => {
    expect(rgbCss('#0f1318')).toBe('rgb(15 19 24)');
    expect(rgbCss('#0f1318', 0.06)).toBe('rgb(15 19 24 / 0.06)');
  });
});
