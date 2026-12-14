/** Typed routes: one definition builds URLs and matches paths, on the web and in mobile deep links. */

type Segments<S extends string> = S extends `${infer Head}/${infer Tail}` ? Head | Segments<Tail> : S;
type ParamName<S> = S extends `:${infer P}` ? P : never;
export type RouteParams<S extends string> = Record<ParamName<Segments<S>>, string | number>;

export interface Route<S extends string> {
  pattern: S;
  path: (
    ...args: keyof RouteParams<S> extends never
      ? [params?: RouteParams<S>, query?: Query]
      : [params: RouteParams<S>, query?: Query]
  ) => string;
  match: (pathname: string) => Record<ParamName<Segments<S>>, string> | null;
}

export type Query = Record<
  string,
  string | number | boolean | null | undefined | readonly (string | number)[]
>;

export function toQueryString(query: Query = {}): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === null || v === undefined || v === false) continue;
    if (Array.isArray(v)) for (const item of v as readonly (string | number)[]) sp.append(k, String(item));
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export function route<const S extends string>(pattern: S): Route<S> {
  const parts = pattern.split('/').filter(Boolean);
  return {
    pattern,
    path: (params?: Record<string, string | number>, query?: Query) =>
      '/' +
      parts
        .map((p) => {
          if (!p.startsWith(':')) return p;
          const v = params?.[p.slice(1)];
          if (v === undefined) throw new Error(`Missing route param "${p.slice(1)}" for ${pattern}`);
          return encodeURIComponent(String(v));
        })
        .join('/') +
      toQueryString(query),
    match: (pathname) => {
      const actual = pathname.split('?')[0]?.split('/').filter(Boolean) ?? [];
      if (actual.length !== parts.length) return null;
      const out: Record<string, string> = {};
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i] ?? '';
        const a = actual[i] ?? '';
        if (p.startsWith(':')) out[p.slice(1)] = decodeURIComponent(a);
        else if (p !== a) return null;
      }
      return out;
    },
  };
}
