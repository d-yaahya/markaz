/** Request logging, tracing and metrics for @markaz/core routers. */
import { toAppError, type Middleware } from '@markaz/core';
import type { Logger } from './logger.ts';
import type { createMetrics } from './metrics.ts';
import type { createTracer } from './tracing.ts';
import { formatTraceparent, parseTraceparent } from './tracing.ts';

export function withObservability(o: {
  logger: Logger;
  metrics?: ReturnType<typeof createMetrics>;
  tracer?: ReturnType<typeof createTracer>;
}): Middleware {
  const duration = o.metrics?.histogram('http_request_duration_seconds', 'HTTP request duration');
  const total = o.metrics?.counter('http_requests_total', 'HTTP requests');
  return async (ctx, next) => {
    const started = Date.now();
    const parent = parseTraceparent(ctx.request.headers.get('traceparent'));
    const span = o.tracer?.start(`${ctx.request.method} ${ctx.url.pathname}`, parent);
    const log = o.logger.child({
      requestId: ctx.requestId,
      method: ctx.request.method,
      path: ctx.url.pathname,
      traceId: span?.span.traceId,
    });
    let status = 500;
    try {
      const res = await next();
      status = res.status;
      if (span) res.headers.set('traceparent', formatTraceparent(span.span));
      return res;
    } catch (e) {
      status = toAppError(e).status;
      throw e;
    } finally {
      const ms = Date.now() - started;
      const labels = { method: ctx.request.method, status: String(status) };
      duration?.observe(ms / 1000, labels);
      total?.inc(labels);
      span?.set('http.status_code', status);
      span?.end(status >= 500 ? 'error' : 'ok');
      (status >= 500 ? log.error : status >= 400 ? log.warn : log.info)('request', { status, ms });
    }
  };
}
