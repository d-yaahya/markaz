/**
 * Safe SQL. Values are always bound as parameters; identifiers are quoted.
 *
 *   sql`select * from ${ident('requests')} where id = ${id}`
 */

export class Sql {
  readonly strings: readonly string[];
  readonly values: readonly unknown[];

  constructor(strings: readonly string[], values: readonly unknown[]) {
    this.strings = strings;
    this.values = values;
  }

  /** Renders `$1, $2, …` placeholders for PostgreSQL. */
  toQuery(): { text: string; values: unknown[] } {
    const values: unknown[] = [];
    const build = (q: Sql): string =>
      q.strings.reduce((acc, str, i) => {
        if (i === 0) return str;
        const v = q.values[i - 1];
        if (v instanceof Sql) return acc + build(v) + str;
        if (v instanceof Raw) return acc + v.text + str;
        values.push(v);
        return acc + `$${String(values.length)}` + str;
      }, '');
    return { text: build(this), values };
  }
}

class Raw {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
}

export function sql(strings: TemplateStringsArray, ...values: unknown[]): Sql {
  return new Sql(strings, values);
}

/** Trusted SQL text. Never pass user input. */
export function raw(text: string): Sql {
  return new Sql(['', ''], [new Raw(text)]);
}

const IDENT = /^[a-z_][a-z0-9_]*$/;

/** A quoted identifier; rejects anything that isn't a plain snake_case name. */
export function ident(...parts: string[]): Sql {
  for (const p of parts) if (!IDENT.test(p)) throw new Error(`Unsafe SQL identifier "${p}"`);
  return raw(parts.map((p) => `"${p}"`).join('.'));
}

export function join(items: readonly Sql[], separator = ', '): Sql {
  if (items.length === 0) return raw('');
  const strings = ['', ...items.slice(1).map(() => separator), ''];
  return new Sql(strings, items);
}

export const empty = raw('');
