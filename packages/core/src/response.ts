/** The single response envelope every markaz API returns. */
import { AppError, codeForStatus, toAppError, type ErrorCode, type FieldError } from './errors.ts';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
}

export interface SuccessBody<T> {
  ok: true;
  data: T;
  meta?: { page?: PageMeta | undefined; [key: string]: unknown } | undefined;
}

export interface ErrorBody {
  ok: false;
  error: {
    code: ErrorCode;
    message: string;
    fields?: FieldError[] | undefined;
    requestId?: string | undefined;
  };
}

export type ApiBody<T> = SuccessBody<T> | ErrorBody;

export function success<T>(data: T, meta?: SuccessBody<T>['meta']): SuccessBody<T> {
  return meta ? { ok: true, data, meta } : { ok: true, data };
}

export function pageMeta(page: number, pageSize: number, total: number): PageMeta {
  return { page, pageSize, total, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

/** Internal errors are reported generically, so stack traces and SQL never reach clients. */
export function failure(error: unknown, requestId?: string): ErrorBody {
  const e = toAppError(error);
  const message = e.code === 'internal' ? 'errors.internal' : e.message;
  return {
    ok: false,
    error: {
      code: e.code,
      message,
      ...(e.fields.length > 0 ? { fields: e.fields } : {}),
      ...(requestId ? { requestId } : {}),
    },
  };
}

/** Reads an envelope on the client: returns data or throws the matching AppError. */
export function unwrap<T>(body: unknown, status: number): SuccessBody<T> {
  if (typeof body === 'object' && body !== null && 'ok' in body) {
    const b = body as ApiBody<T>;
    if (b.ok) return b;
    throw new AppError(b.error.code, { message: b.error.message, fields: b.error.fields });
  }
  throw new AppError(codeForStatus(status), { message: 'errors.badResponse' });
}
