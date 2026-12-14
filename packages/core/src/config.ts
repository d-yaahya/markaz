/** Typed configuration: environment variables and layered settings (system → organization → user). */
import type { z } from 'zod';
import { AppError } from './errors.ts';
import { toFieldErrors } from './validation.ts';

export const environments = ['development', 'test', 'staging', 'production'] as const;
export type Environment = (typeof environments)[number];

/**
 * Parses configuration once at startup and fails fast, listing every missing
 * or invalid variable. Pass the source (e.g. `process.env`) explicitly.
 */
export function defineConfig<S extends z.ZodType>(
  schema: S,
  source: Record<string, string | undefined>,
): z.infer<S> {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const fields = toFieldErrors(parsed.error);
    throw new AppError('internal', {
      message: `Invalid configuration: ${fields.map((f) => `${f.path} (${f.message})`).join(', ')}`,
      fields,
    });
  }
  return parsed.data;
}

export type SettingScope = 'system' | 'org' | 'user';

export interface SettingDefinition<T> {
  default: T;
  /** The most specific scope allowed to change it. */
  scope: SettingScope;
  schema?: z.ZodType<T> | undefined;
}

export function defineSettings<const T extends Record<string, SettingDefinition<unknown>>>(defs: T): T {
  return defs;
}

type Values<T extends Record<string, SettingDefinition<unknown>>> = { [K in keyof T]: T[K]['default'] };

/**
 * Resolves settings: user values override organization values, which override
 * system values, which override defaults, each only where the scope allows.
 */
export function resolveSettings<T extends Record<string, SettingDefinition<unknown>>>(
  defs: T,
  layers: { system?: Record<string, unknown>; org?: Record<string, unknown>; user?: Record<string, unknown> },
): Values<T> {
  const rank: Record<SettingScope, number> = { system: 0, org: 1, user: 2 };
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(defs)) {
    let value = def.default;
    for (const scope of ['system', 'org', 'user'] as const) {
      const layer = layers[scope];
      if (!layer || rank[scope] > rank[def.scope] || !(key in layer)) continue;
      const candidate = layer[key];
      if (!def.schema || def.schema.safeParse(candidate).success) value = candidate;
    }
    out[key] = value;
  }
  return out as Values<T>;
}
