import { describe, expect, it } from 'vitest';
import { auditContrast } from './contrast.ts';
import { modes } from './semantic.ts';
import { palette, steps, type ColorScale } from './primitives.ts';
import { createTheme } from './theme.ts';

const scale = (hex: string): ColorScale =>
  Object.fromEntries(steps.map((s) => [s, hex])) as unknown as ColorScale;

describe('createTheme', () => {
  it('resolves every color role to a hex value in both modes', () => {
    for (const mode of modes) {
      const json = JSON.stringify(createTheme(mode).color);
      expect(json).not.toMatch(/"[a-z]+\.\d+"/);
      expect(json.match(/#[0-9a-f]{6}/g)?.length).toBeGreaterThan(30);
    }
  });

  it('meets WCAG contrast for every promised pair in both modes', () => {
    for (const mode of modes) {
      const failures = auditContrast(createTheme(mode)).filter((r) => !r.pass);
      expect(failures, `${mode}: ${JSON.stringify(failures)}`).toEqual([]);
    }
  });

  it('rebrands through the palette without touching other scales', () => {
    const theme = createTheme('light', { palette: { brand: palette.green } });
    expect(theme.color.brand.default).toBe(palette.green[600]);
    expect(theme.color.danger.default).toBe(palette.red[600]);
  });

  it('lets apps catch a brand that breaks contrast', () => {
    const theme = createTheme('light', { palette: { brand: scale('#ffe680') } });
    const failing = auditContrast(theme)
      .filter((r) => !r.pass)
      .map((r) => `${r.fg}/${r.bg}`);
    expect(failing).toContain('brand.on/brand.default');
  });

  it('keeps touch targets at 44 or more', () => {
    const { size } = createTheme();
    expect(size.touchTarget).toBeGreaterThanOrEqual(44);
    expect(Math.min(...Object.values(size.control))).toBeGreaterThanOrEqual(44);
  });

  it('overrides font stacks', () => {
    const theme = createTheme('light', { fontFamily: { sans: ['"My Arabic"', 'sans-serif'] } });
    expect(theme.font.family.sans[0]).toBe('"My Arabic"');
    expect(theme.font.family.mono).toEqual(createTheme().font.family.mono);
  });
});
