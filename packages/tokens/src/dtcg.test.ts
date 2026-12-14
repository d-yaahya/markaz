import { describe, expect, it } from 'vitest';
import { toDtcg } from './dtcg.ts';
import { createTheme } from './theme.ts';

describe('toDtcg', () => {
  const doc = toDtcg(createTheme('dark')) as Record<string, Record<string, unknown>>;

  it('groups tokens with a $type and leaves with a $value', () => {
    expect(doc.color?.$type).toBe('color');
    const surface = (doc.color?.bg as Record<string, { $value: { hex: string } }>).surface;
    expect(surface?.$value.hex).toBe(createTheme('dark').color.bg.surface);
  });

  it('uses unit objects for dimensions and durations', () => {
    expect(doc).toMatchObject({
      space: { '4': { $value: { value: 16, unit: 'px' } } },
      duration: { fast: { $value: { value: 120, unit: 'ms' } } },
    });
  });
});
