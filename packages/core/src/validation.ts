/**
 * Validation, wrapping Zod (ADR-0006). Apps import `z` from here, never from
 * `zod`, so the library can be upgraded in one place.
 */
import { z } from 'zod';
import { AppError, type FieldError } from './errors.ts';
import { err, ok, type Result } from './result.ts';
import { isSaudiNationalId, normalizeSaudiMobile } from './saudi.ts';

export { z };
export type Schema<T = unknown> = z.ZodType<T>;
export type Infer<S extends z.ZodType> = z.infer<S>;

const keyFor: Partial<Record<string, string>> = {
  invalid_type: 'validation.invalidType',
  too_small: 'validation.tooSmall',
  too_big: 'validation.tooBig',
  invalid_format: 'validation.invalidFormat',
  invalid_value: 'validation.invalidValue',
  unrecognized_keys: 'validation.unknownField',
  custom: 'validation.invalid',
};

export function toFieldErrors(error: z.ZodError): FieldError[] {
  return error.issues.map((issue) => {
    const params: Record<string, string | number> = {};
    if ('minimum' in issue && (typeof issue.minimum === 'number' || typeof issue.minimum === 'bigint'))
      params.min = Number(issue.minimum);
    if ('maximum' in issue && (typeof issue.maximum === 'number' || typeof issue.maximum === 'bigint'))
      params.max = Number(issue.maximum);
    const missing = issue.code === 'invalid_type' && issue.input === undefined;
    const message = missing
      ? 'validation.required'
      : issue.message.startsWith('validation.')
        ? issue.message
        : (keyFor[issue.code] ?? 'validation.invalid');
    return {
      path: issue.path.map(String).join('.'),
      message,
      ...(Object.keys(params).length ? { params } : {}),
    };
  });
}

export function validate<T>(schema: z.ZodType<T>, input: unknown): Result<T, AppError> {
  const parsed = schema.safeParse(input);
  return parsed.success
    ? ok(parsed.data)
    : err(new AppError('validation', { message: 'errors.validation', fields: toFieldErrors(parsed.error) }));
}

/** Parses or throws an AppError('validation') carrying field errors. */
export function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = validate(schema, input);
  if (!r.ok) throw r.error;
  return r.value;
}

/** Reusable field schemas with markaz error keys. */
export const fields = {
  id: z.uuid({ error: 'validation.id' }),
  email: z.email({ error: 'validation.email' }),
  saudiMobile: z
    .string()
    .refine((v) => normalizeSaudiMobile(v) !== null, { error: 'validation.saudiMobile' })
    .transform((v) => normalizeSaudiMobile(v) ?? v),
  nationalId: z.string().refine(isSaudiNationalId, { error: 'validation.nationalId' }),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};
