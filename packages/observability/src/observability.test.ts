import { createRouter, defineEndpoint } from '@markaz/core';
import { describe, expect, it, vi } from 'vitest';
import {
  createAnalytics,
  createErrorTracker,
  createLogger,
  createMetrics,
  createSecurityMonitor,
  createTracer,
  createUsageMeter,
  formatTraceparent,
  memoryTransport,
  parseTraceparent,
  runHealthChecks,
  withObservability,
  type Span,
} from './index.ts';

describe('logger', () => {
  it('filters by level, binds context and redacts secrets and personal data', () => {
    const t = memoryTransport();
    const log = createLogger({
      level: 'info',
      transport: t,
      base: { service: 'api' },
      now: () => new Date('2026-12-14T10:00:00Z'),
    });
    log.debug('hidden');
    log
      .child({ requestId: 'r1' })
      .info('login', { user: { phone: '+966500000000', password: 'x' }, ok: true });
    expect(t.records).toEqual([
      {
        time: '2026-12-14T10:00:00.000Z',
        level: 'info',
        msg: 'login',
        service: 'api',
        requestId: 'r1',
        user: { phone: '[redacted]', password: '[redacted]' },
        ok: true,
      },
    ]);
  });
});

describe('tracing', () => {
  it('parses and continues W3C traceparent', () => {
    const header = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    const ctx = parseTraceparent(header);
    expect(ctx).toEqual({
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      spanId: '00f067aa0ba902b7',
      sampled: true,
    });
    expect(parseTraceparent('00-00000000000000000000000000000000-00f067aa0ba902b7-01')).toBeNull();
    const spans: Span[] = [];
    const s = createTracer((sp) => spans.push(sp)).start('db.query', ctx);
    s.end();
    expect(spans[0]?.traceId).toBe(ctx?.traceId);
    expect(spans[0]?.parentSpanId).toBe('00f067aa0ba902b7');
    const first = spans[0];
    if (!first) throw new Error('no span exported');
    expect(formatTraceparent(first)).toMatch(/^00-4bf92f3577b34da6a3ce929d0e0e4736-[0-9a-f]{16}-01$/);
  });
});

describe('metrics and health', () => {
  it('exposes Prometheus text', () => {
    const m = createMetrics();
    m.counter('jobs_total', 'Jobs').inc({ type: 'sms' }, 2);
    m.histogram('latency_seconds', 'Latency', [0.1, 1]).observe(0.5);
    const text = m.toPrometheus();
    expect(text).toContain('jobs_total{type="sms"} 2');
    expect(text).toContain('latency_seconds_bucket{le="0.1"} 0');
    expect(text).toContain('latency_seconds_bucket{le="1"} 1');
    expect(text).toContain('latency_seconds_count 1');
  });

  it('reports degraded and down', async () => {
    const ok = { run: () => Promise.resolve() };
    const fail = { run: () => Promise.reject(new Error('no')) };
    expect((await runHealthChecks({ db: ok, cache: { ...fail, critical: false } })).status).toBe('degraded');
    const r = await runHealthChecks({ db: { run: () => new Promise<void>(() => undefined) } }, 20);
    expect(r).toMatchObject({ status: 'down', checks: { db: { status: 'fail', error: 'timeout' } } });
  });
});

describe('tracking', () => {
  it('groups repeated errors and redacts context', () => {
    let t = 0;
    const send = vi.fn();
    const tracker = createErrorTracker(send, { now: () => t });
    const boom = () => new Error('Request 123 failed');
    tracker.capture(boom(), { token: 'secret' });
    tracker.capture(boom());
    t = 61000;
    tracker.capture(new Error('Request 456 failed'));
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0]?.[0]).toMatchObject({ context: { token: '[redacted]' } });
  });

  it('tracks nothing without consent and drops personal props', async () => {
    let consent = false;
    const sent: unknown[] = [];
    const a = createAnalytics({
      consent: () => consent,
      anonymousId: 'anon',
      batchSize: 1,
      send: (b) => {
        sent.push(...b);
        return Promise.resolve();
      },
    });
    await a.track('opened');
    expect(sent).toHaveLength(0);
    consent = true;
    await a.track('submitted', { category: 'roads', phone: '05', userEmail: 'x' });
    expect(sent).toMatchObject([{ name: 'submitted', props: { category: 'roads' } }]);
  });

  it('meters usage and detects brute force', () => {
    const meter = createUsageMeter();
    meter.add('t1', 'sms', 2, new Date('2026-12-14'));
    meter.add('t1', 'sms', 1, new Date('2026-12-15'));
    expect(meter.total('t1', 'sms')).toBe(3);
    const alerts: string[] = [];
    let t = 0;
    const mon = createSecurityMonitor(
      (a) => alerts.push(`${a.rule.severity}:${a.key}`),
      undefined,
      () => t,
    );
    for (let i = 0; i < 5; i++) {
      mon.record('auth.failed', '1.2.3.4');
      t += 1000;
    }
    expect(alerts).toEqual(['warning:1.2.3.4']);
  });
});

describe('router middleware', () => {
  it('logs, measures and propagates the trace', async () => {
    const t = memoryTransport();
    const metrics = createMetrics();
    const router = createRouter({
      middleware: [
        withObservability({
          logger: createLogger({ transport: t }),
          metrics,
          tracer: createTracer(() => undefined),
        }),
      ],
      versions: {
        v1: { endpoints: [defineEndpoint({ method: 'GET', path: '/x', handler: () => Promise.resolve(1) })] },
      },
    });
    const res = await router.handle(
      new Request('https://a/api/v1/x', {
        headers: { traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01' },
      }),
    );
    expect(res.headers.get('traceparent')).toMatch(/^00-4bf92f3577b34da6a3ce929d0e0e4736-/);
    expect(t.records[0]).toMatchObject({
      msg: 'request',
      status: 200,
      path: '/api/v1/x',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
    });
    expect(metrics.toPrometheus()).toContain('http_requests_total{method="GET",status="200"} 1');
  });
});
