import { describe, expect, it } from 'vitest';
import { palette } from './primitives.ts';
import { cssVar, toCss } from './css.ts';

describe('toCss', () => {
  const css = toCss();

  it('names variables with the mk prefix in kebab-case', () => {
    expect(cssVar('color', 'text', 'primary')).toBe('--mk-color-text-primary');
    expect(cssVar('size', 'touchTarget')).toBe('--mk-size-touch-target');
    expect(cssVar('space', 0.5)).toBe('--mk-space-0-5');
  });

  it('points semantic colors at palette variables so apps can rebrand', () => {
    expect(css).toContain('--mk-color-brand-default: var(--mk-palette-brand-600);');
    expect(css).toContain(`--mk-palette-brand-600: ${palette.brand[600]};`);
  });

  it('emits sizes in rem and motion in ms', () => {
    expect(css).toContain('--mk-space-4: 1rem;');
    expect(css).toContain('--mk-font-size-md: 1rem;');
    expect(css).toContain('--mk-duration-normal: 200ms;');
    expect(css).toContain('--mk-easing-standard: cubic-bezier(0.2, 0, 0, 1);');
  });

  it('follows the OS color scheme and allows forcing either mode', () => {
    expect(css).toContain('@media (prefers-color-scheme: dark)');
    expect(css).toContain(":root:not([data-theme='light'])");
    expect(css).toContain("[data-theme='dark'] {");
    expect(css).toContain('color-scheme: dark;');
  });

  it('turns motion off for users who ask for reduced motion', () => {
    const reduced = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(reduced).toContain('--mk-duration-normal: 0ms;');
  });

  it('writes the given brand palette', () => {
    expect(toCss({ palette: { brand: palette.green } })).toContain(
      `--mk-palette-brand-600: ${palette.green[600]};`,
    );
  });
});
