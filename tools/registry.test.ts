import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { render, validate, type Registry } from './registry.ts';

const reg = JSON.parse(
  readFileSync(new URL('../registry/centralizations.json', import.meta.url), 'utf8'),
) as Registry;

describe('registry', () => {
  it('holds valid items numbered 1..n with no gaps', () => {
    expect(validate(reg)).toEqual([]);
    const items = reg.sections.flatMap((s) => s.items);
    expect(items.at(-1)?.[0]).toBe(items.length);
  });

  it('reports duplicates, gaps and unknown values', () => {
    const bad: Registry = {
      ...reg,
      sections: [
        {
          id: '01',
          ar: 'س',
          en: 'S',
          items: [
            [1, 'أ', 'A', 'build', 'tokens', 'done'],
            [1, 'ب', 'B', 'nope', 'nowhere', 'maybe'],
            [5, 'ج', 'C', 'build', 'ui', 'planned'],
          ],
        },
      ],
    };
    const errors = validate(bad).join('\n');
    expect(errors).toContain('duplicate id');
    expect(errors).toContain('expected id 2');
    expect(errors).toContain('unknown type "nope"');
    expect(errors).toContain('unknown package "nowhere"');
    expect(errors).toContain('unknown status "maybe"');
  });

  it('renders every item into the markdown', () => {
    const md = render(reg);
    expect(md).toContain('| Developer CLI |');
    expect(md).toContain('## 12. Mobile apps (Android & iOS)');
    expect(md).toContain('## 11. Development, testing & delivery');
  });
});
