/**
 * One error model for every markaz app. Each error has a stable `code`, an
 * HTTP status and an i18n message key; details never leak internals.
 */

export const errorCodes = {
  validation: 400,
  unauthenticated: 401,
  forbidden: 403,
  notFound: 404,
  conflict: 409,
  gone: 410,
  payloadTooLarge: 413,
  unsupportedMediaType: 415,
  rateLimited: 429,
  internal: 500,
  unavailable: 503,
  timeout: 504,
} as const;

export type ErrorCode = keyof typeof errorCodes;

export interface FieldError {
  /** Dot path of the field, e.g. `address.city`. */
  path: string;
  /** i18n key, e.g. `validation.required`. */
  message: string;
  params?: Record<string, string | number> | undefined;
}

export interface AppErrorOptions {
  message?: string | undefined;
  fields?: FieldError[] | undefined;
  details?: Record<string, unknown> | undefined;
  cause?: unknown;
  /** Seconds the client should wait, for `rateLimited` and `unavailable`. */
  retryAfter?: number | undefined;
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields: FieldError[];
  readonly details: Record<string, unknown>;
  readonly retryAfter: number | undefined;

  constructor(code: ErrorCode, options: AppErrorOptions = {}) {
    super(options.message ?? `errors.${code}`, { cause: options.cause });
    this.name = 'AppError';
    this.code = code;
    this.status = errorCodes[code];
    this.fields = options.fields ?? [];
    this.details = options.details ?? {};
    this.retryAfter = options.retryAfter;
  }

  /** Whether retrying the same request may succeed. */
  get retryable(): boolean {
    return this.code === 'rateLimited' || this.code === 'unavailable' || this.code === 'timeout';
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Normalizes anything thrown into an AppError; unknown errors become `internal`. */
export function toAppError(value: unknown): AppError {
  if (isAppError(value)) return value;
  if (value instanceof Error && value.name === 'AbortError') return new AppError('timeout', { cause: value });
  return new AppError('internal', { cause: value });
}

export function codeForStatus(status: number): ErrorCode {
  const found = (Object.entries(errorCodes) as [ErrorCode, number][]).find(([, s]) => s === status);
  if (found) return found[0];
  return status >= 500 ? 'internal' : 'validation';
}
