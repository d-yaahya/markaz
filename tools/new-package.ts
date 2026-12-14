/**
 * Scaffolds a new workspace package under packages/<name>.
 *
 *   npm run new:package -- <name> "<one-line description>"
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCOPE = '@markaz';
const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

/** Returns the files to create, keyed by path relative to the package folder. */
export function packageFiles(name: string, description: string): Record<string, string> {
  if (!NAME.test(name)) throw new Error(`Invalid package name "${name}": use kebab-case, e.g. "data-table".`);
  if (!description.trim()) throw new Error('A one-line description is required.');

  const pkg = {
    name: `${SCOPE}/${name}`,
    version: '0.0.0',
    description,
    license: 'MIT',
    type: 'module',
    sideEffects: false,
    exports: { '.': './src/index.ts' },
    files: ['src', '!src/**/*.test.ts'],
    scripts: { typecheck: 'tsc -p tsconfig.json' },
  };

  return {
    'package.json': JSON.stringify(pkg, null, 2) + '\n',
    // Platform-agnostic by default (ADR-0009): web-standard APIs (fetch, URL,
    // crypto) but no Node types; lint blocks browser-only globals.
    'tsconfig.json':
      JSON.stringify(
        {
          extends: '../../tsconfig.base.json',
          compilerOptions: { lib: ['ES2023', 'DOM'], types: [] },
          include: ['src'],
        },
        null,
        2,
      ) + '\n',
    'README.md': `# ${SCOPE}/${name}\n\n${description}\n\n## Usage\n\n\`\`\`ts\nimport {} from '${SCOPE}/${name}';\n\`\`\`\n`,
    'src/index.ts': `/** ${description} */\nexport {};\n`,
  };
}

export function scaffold(root: string, name: string, description: string): string {
  const files = packageFiles(name, description);
  const dir = join(root, 'packages', name);
  if (existsSync(dir)) throw new Error(`packages/${name} already exists.`);
  for (const [rel, content] of Object.entries(files)) {
    const path = join(dir, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return dir;
}

function main(): void {
  const [name = '', description = ''] = process.argv.slice(2);
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const dir = scaffold(root, name, description);
    console.log(
      `Created ${dir}. Next: npm install, then add the package to registry/centralizations.json items.`,
    );
  } catch (err) {
    console.error((err as Error).message);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
