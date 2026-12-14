/** One API client for web and mobile: versioned URLs, auth, timeouts, retries and typed errors. */
import { AppError, toAppError } from './errors.ts';
import { unwrap, type SuccessBody } from './response.ts';
import { retry, type RetryOptions } from './retry.ts';
import { toQueryString, type Query } from './routes.ts';
import { parse, type Schema } from './validation.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientOptions {
  baseUrl: string;
  version?: string | undefined;
  fetch?: typeof fetch | undefined;
  getToken?: (() => string | null | Promise<string | null>) | undefined;
  locale?: string | (() => string) | undefined;
  headers?: Record<string, string> | undefined;
  timeoutMs?: number | undefined;
  retry?: RetryOptions | undefined;
  onError?: ((error: AppError) => void) | undefined;
}

export interface RequestOptions<T> {
  query?: Query | undefined;
  body?: unknown;
  signal?: AbortSignal | undefined;
  /** Makes a non-idempotent request safe to retry; the server de-duplicates on it. */
  idempotencyKey?: string | undefined;
  /** Validates the response data at runtime. */
  schema?: Schema<T> | undefined;
  headers?: Record<string, string> | undefined;
}

export interface ApiClient {
  request: <T>(method: Method, path: string, options?: RequestOptions<T>) => Promise<SuccessBody<T>>;
  get: <T>(path: string, options?: RequestOptions<T>) => Promise<T>;
  post: <T>(path: string, body?: unknown, options?: RequestOptions<T>) => Promise<T>;
  put: <T>(path: string, body?: unknown, options?: RequestOptions<T>) => Promise<T>;
  patch: <T>(path: string, body?: unknown, options?: RequestOptions<T>) => Promise<T>;
  delete: <T>(path: string, options?: RequestOptions<T>) => Promise<T>;
}

const IDEMPOTENT = new Set<Method>(['GET', 'PUT', 'DELETE']);

export function createApiClient(options: ApiClientOptions): ApiClient {
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis);
  const base = options.baseUrl.replace(/\/+$/, '');
  const version = options.version ?? 'v1';

  const once = async <T>(method: Method, path: string, o: RequestOptions<T>): Promise<SuccessBody<T>> => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort(new AppError('timeout'));
    }, options.timeoutMs ?? 15000);
    const abort = (): void => {
      controller.abort(o.signal?.reason);
    };
    o.signal?.addEventListener('abort', abort, { once: true });
    try {
      const token = await options.getToken?.();
      const locale = typeof options.locale === 'function' ? options.locale() : options.locale;
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Request-Id': crypto.randomUUID(),
        ...options.headers,
        ...o.headers,
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (locale) headers['Accept-Language'] = locale;
      if (o.idempotencyKey) headers['Idempotency-Key'] = o.idempotencyKey;
      if (o.body !== undefined) headers['Content-Type'] = 'application/json';

      let res: Response;
      try {
        res = await doFetch(`${base}/api/${version}${path}${toQueryString(o.query)}`, {
          method,
          headers,
          signal: controller.signal,
          ...(o.body !== undefined ? { body: JSON.stringify(o.body) } : {}),
        });
      } catch (e) {
        if (controller.signal.reason instanceof AppError) throw controller.signal.reason;
        throw new AppError('unavailable', { message: 'errors.network', cause: e });
      }
      const text = await res.text();
      let json: unknown = undefined;
      try {
        json = text ? JSON.parse(text) : undefined;
      } catch {
        // Non-JSON body; unwrap reports it by status.
      }
      try {
        const body = unwrap<T>(json, res.status);
        return o.schema ? { ...body, data: parse(o.schema, body.data) } : body;
      } catch (e) {
        const retryAfter = Number(res.headers.get('Retry-After'));
        if (e instanceof AppError && retryAfter > 0)
          throw new AppError(e.code, { message: e.message, fields: e.fields, retryAfter });
        throw e;
      }
    } finally {
      clearTimeout(timer);
      o.signal?.removeEventListener('abort', abort);
    }
  };

  const request = async <T>(
    method: Method,
    path: string,
    o: RequestOptions<T> = {},
  ): Promise<SuccessBody<T>> => {
    const canRetry = IDEMPOTENT.has(method) || Boolean(o.idempotencyKey);
    try {
      return await retry(() => once(method, path, o), {
        ...options.retry,
        retries: canRetry ? (options.retry?.retries ?? 2) : 0,
        signal: o.signal,
      });
    } catch (e) {
      const error = toAppError(e);
      options.onError?.(error);
      throw error;
    }
  };

  return {
    request,
    get: async (path, o) => (await request('GET', path, o)).data,
    post: async (path, body, o) => (await request('POST', path, { ...o, body })).data,
    put: async (path, body, o) => (await request('PUT', path, { ...o, body })).data,
    patch: async (path, body, o) => (await request('PATCH', path, { ...o, body })).data,
    delete: async (path, o) => (await request('DELETE', path, o)).data,
  };
}
