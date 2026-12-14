import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { packageFiles, scaffold } from './new-package.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('new-package', () => {
  it('rejects names that are not kebab-case', () => {
    expect(() => packageFiles('DataTable', 'x')).toThrow(/kebab-case/);
    expect(() => packageFiles('data_table', 'x')).toThrow(/kebab-case/);
    expect(() => packageFiles('tokens', ' ')).toThrow(/description/);
  });

  it('writes a scoped ESM package', () => {
    const root = mkdtempSync(join(tmpdir(), 'markaz-'));
    dirs.push(root);
    const dir = scaffold(root, 'data-table', 'Sortable, filterable tables.');
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg.name).toBe('@markaz/data-table');
    expect(pkg.type).toBe('module');
    expect(existsSync(join(dir, 'src/index.ts'))).toBe(true);
    const ts = JSON.parse(readFileSync(join(dir, 'tsconfig.json'), 'utf8')) as {
      compilerOptions: { lib: string[]; types: string[] };
    };
    expect(ts.compilerOptions.lib).toEqual(['ES2023', 'DOM']);
    expect(ts.compilerOptions.types).toEqual([]);
    expect(() => scaffold(root, 'data-table', 'again')).toThrow(/already exists/);
  });
});
