/**
 * Localization: nested message catalogs, `{name}` interpolation and ICU-style
 * plurals (`{count, plural, one {…} two {…} few {…} many {…} other {…}}`),
 * which Arabic needs: it has six plural forms.
 */
export interface Messages {
  [key: string]: string | Messages;
}

export type Params = Record<string, string | number | Date | null | undefined>;

const RTL = new Set(['ar', 'fa', 'he', 'ur', 'ps', 'ckb', 'dv', 'yi']);

export function directionOf(locale: string): 'rtl' | 'ltr' {
  return RTL.has(locale.split('-')[0]?.toLowerCase() ?? '') ? 'rtl' : 'ltr';
}

function lookup(messages: Messages | undefined, key: string): string | undefined {
  let node: string | Messages | undefined = messages;
  for (const part of key.split('.')) {
    if (typeof node !== 'object') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** Finds the `}` matching the `{` at `start`. */
function matchBrace(s: string, start: number): number {
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

export interface I18nOptions {
  locale: string;
  messages: Record<string, Messages>;
  fallbackLocale?: string | undefined;
  /** Numbering system for interpolated numbers. Default `latn`. */
  numerals?: 'latn' | 'arab' | undefined;
  onMissing?: ((key: string, locale: string) => void) | undefined;
}

export interface I18n {
  locale: string;
  dir: 'rtl' | 'ltr';
  t: (key: string, params?: Params) => string;
  has: (key: string) => boolean;
}

export function createI18n(options: I18nOptions): I18n {
  const { locale, messages } = options;
  const fallback = options.fallbackLocale ?? 'en';
  const tag = `${locale}-u-nu-${options.numerals ?? 'latn'}`;
  const plural = new Intl.PluralRules(locale);
  const number = new Intl.NumberFormat(tag);

  const fmtValue = (v: Params[string]): string => {
    if (typeof v === 'number') return number.format(v);
    if (v instanceof Date) return new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(v);
    return v ?? '';
  };

  const render = (template: string, params: Params): string => {
    let out = '';
    for (let i = 0; i < template.length; i++) {
      if (template[i] !== '{') {
        out += template[i] ?? '';
        continue;
      }
      const end = matchBrace(template, i);
      if (end < 0) return out + template.slice(i);
      const inner = template.slice(i + 1, end);
      const [name = '', kind, ...rest] = inner.split(',');
      const key = name.trim();
      if (kind?.trim() === 'plural') {
        const n = Number(params[key] ?? 0);
        const body = rest.join(',');
        const forms = new Map<string, string>();
        const re = /\s*(=\d+|zero|one|two|few|many|other)\s*\{/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(body))) {
          const open = m.index + m[0].length - 1;
          const close = matchBrace(body, open);
          if (close < 0) break;
          forms.set(m[1] ?? 'other', body.slice(open + 1, close));
          re.lastIndex = close + 1;
        }
        const chosen = forms.get(`=${String(n)}`) ?? forms.get(plural.select(n)) ?? forms.get('other') ?? '';
        out += render(chosen.replace(/#/g, number.format(n)), params);
      } else {
        out += key in params ? fmtValue(params[key]) : `{${inner}}`;
      }
      i = end;
    }
    return out;
  };

  const find = (key: string): string | undefined =>
    lookup(messages[locale], key) ??
    lookup(messages[locale.split('-')[0] ?? ''], key) ??
    lookup(messages[fallback], key);

  return {
    locale,
    dir: directionOf(locale),
    has: (key) => find(key) !== undefined,
    t: (key, params = {}) => {
      const template = find(key);
      if (template === undefined) {
        options.onMissing?.(key, locale);
        return key;
      }
      return render(template, params);
    },
  };
}

/** Deep-merges catalogs, later ones winning. Apps extend markaz messages this way. */
export function mergeMessages(...catalogs: Messages[]): Messages {
  const out: Messages = {};
  for (const catalog of catalogs) {
    for (const [k, v] of Object.entries(catalog)) {
      const prev = out[k];
      out[k] = typeof v === 'object' && typeof prev === 'object' ? mergeMessages(prev, v) : v;
    }
  }
  return out;
}
