/**
 * Framework-agnostic API server on Web-standard Request/Response. Works in
 * Next.js route handlers, Node, Bun, Deno and edge runtimes.
 */
import { AppError, toAppError } from './errors.ts';
import { failure, success, type SuccessBody } from './response.ts';
import { route } from './routes.ts';
import type { RateLimiter } from './rate-limit.ts';
import { securityHeaders, type SecurityHeaderOptions } from './security-headers.ts';
import { parse, type Schema } from './validation.ts';

export interface Context {
  request: Request;
  url: URL;
  params: Record<string, string>;
  requestId: string;
  locale: string;
  version: string;
  /** Per-request values set by middleware, e.g. the authenticated user. */
  state: Record<string, unknown>;
}

export type Next = () => Promise<Response>;
export type Middleware = (ctx: Context, next: Next) => Promise<Response>;

export interface Endpoint<I = unknown> {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  /** Validates the JSON body, or the query string for GET and DELETE. */
  input?: Schema<I> | undefined;
  middleware?: Middleware[] | undefined;
  // Method syntax keeps endpoints with different inputs assignable to one list.
  handler(ctx: Context & { input: I }): Promise<unknown>;
  /** Success status; default 200. */
  status?: number | undefined;
}

export function defineEndpoint<I = undefined>(endpoint: Endpoint<I>): Endpoint<I> {
  return endpoint;
}

export interface VersionInfo {
  endpoints: Endpoint[];
  /** Marks a version deprecated; responses carry Deprecation and Sunset headers. */
  sunset?: Date | undefined;
}

export interface RouterOptions {
  basePath?: string | undefined;
  versions: Record<string, VersionInfo>;
  middleware?: Middleware[] | undefined;
  defaultLocale?: string | undefined;
  onError?: ((error: AppError, ctx: Context) => void) | undefined;
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

export function compose(
  middleware: Middleware[],
  final: (ctx: Context) => Promise<Response>,
): (ctx: Context) => Promise<Response> {
  return (ctx) => {
    const run = (i: number): Promise<Response> => {
      const mw = middleware[i];
      return mw ? mw(ctx, () => run(i + 1)) : final(ctx);
    };
    return run(0);
  };
}

export function createRouter(options: RouterOptions): { handle: (request: Request) => Promise<Response> } {
  const base = (options.basePath ?? '/api').replace(/\/+$/, '');
  const table = Object.entries(options.versions).flatMap(([version, info]) =>
    info.endpoints.map((e) => ({ version, info, endpoint: e, route: route(e.path) })),
  );

  return {
    handle: async (request) => {
      const url = new URL(request.url);
      const ctx: Context = {
        request,
        url,
        params: {},
        requestId: request.headers.get('X-Request-Id') ?? crypto.randomUUID(),
        locale:
          request.headers.get('Accept-Language')?.split(',')[0]?.trim() ?? options.defaultLocale ?? 'ar',
        version: '',
        state: {},
      };

      const dispatch = async (): Promise<Response> => {
        const rest = url.pathname.startsWith(`${base}/`) ? url.pathname.slice(base.length + 1) : null;
        const [version = '', ...pathParts] = rest?.split('/') ?? [];
        const path = '/' + pathParts.join('/');
        const candidates = table.filter((r) => r.version === version && r.route.match(path));
        if (candidates.length === 0) throw new AppError('notFound');
        const hit = candidates.find((r) => r.endpoint.method === request.method);
        if (!hit)
          throw new AppError('validation', {
            message: 'errors.methodNotAllowed',
            details: { allow: candidates.map((c) => c.endpoint.method) },
          });
        ctx.version = version;
        ctx.params = hit.route.match(path) ?? {};

        const run = compose(hit.endpoint.middleware ?? [], async (c) => {
          let input: unknown = undefined;
          if (hit.endpoint.input) {
            const raw: unknown =
              request.method === 'GET' || request.method === 'DELETE'
                ? Object.fromEntries(c.url.searchParams)
                : await request.json().catch(() => {
                    throw new AppError('validation', { message: 'errors.invalidJson' });
                  });
            input = parse(hit.endpoint.input, raw);
          }
          const data = await hit.endpoint.handler({ ...c, input });
          const headers: Record<string, string> = {};
          if (hit.info.sunset) {
            headers.Deprecation = 'true';
            headers.Sunset = hit.info.sunset.toUTCString();
          }
          const body: SuccessBody<unknown> =
            typeof data === 'object' && data !== null && 'ok' in data && data.ok === true
              ? (data as SuccessBody<unknown>)
              : success(data);
          return json(body, hit.endpoint.status ?? 200, headers);
        });
        return run(ctx);
      };

      try {
        const response = await compose(options.middleware ?? [], dispatch)(ctx);
        response.headers.set('X-Request-Id', ctx.requestId);
        return response;
      } catch (e) {
        const error = toAppError(e);
        options.onError?.(error, ctx);
        const headers: Record<string, string> = { 'X-Request-Id': ctx.requestId };
        if (error.retryAfter) headers['Retry-After'] = String(error.retryAfter);
        const status = error.message === 'errors.methodNotAllowed' ? 405 : error.status;
        return json(failure(error, ctx.requestId), status, headers);
      }
    },
  };
}

/** Adds security headers to every response. */
export function withSecurityHeaders(options?: SecurityHeaderOptions): Middleware {
  const headers = securityHeaders(options);
  return async (_ctx, next) => {
    const res = await next();
    for (const [k, v] of Object.entries(headers)) if (!res.headers.has(k)) res.headers.set(k, v);
    return res;
  };
}

/** Rejects with 429 when the key (by default the client IP) exceeds the limit. */
export function withRateLimit(
  limiter: RateLimiter,
  key: (ctx: Context) => string = defaultClientKey,
): Middleware {
  return async (ctx, next) => {
    const r = await limiter.check(key(ctx));
    if (!r.allowed) throw new AppError('rateLimited', { retryAfter: r.retryAfterSeconds });
    const res = await next();
    res.headers.set('RateLimit-Limit', String(r.limit));
    res.headers.set('RateLimit-Remaining', String(r.remaining));
    return res;
  };
}

function defaultClientKey(ctx: Context): string {
  return (
    ctx.request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
    ctx.request.headers.get('X-Real-IP') ??
    'anonymous'
  );
}
