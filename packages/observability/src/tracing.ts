/** W3C Trace Context (`traceparent`) and lightweight spans that any exporter (e.g. OpenTelemetry) can receive. */

export interface TraceContext {
  traceId: string;
  spanId: string;
  sampled: boolean;
}

export interface Span extends TraceContext {
  name: string;
  parentSpanId?: string | undefined;
  start: number;
  end?: number | undefined;
  attributes: Record<string, string | number | boolean>;
  status: 'ok' | 'error' | 'unset';
}

export type SpanExporter = (span: Span) => void;

const hex = (bytes: number): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('');

export function parseTraceparent(header: string | null | undefined): TraceContext | null {
  const m = /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/.exec(header?.trim() ?? '');
  if (!m?.[1] || !m[2] || !m[3] || /^0+$/.test(m[1]) || /^0+$/.test(m[2])) return null;
  return { traceId: m[1], spanId: m[2], sampled: (Number.parseInt(m[3], 16) & 1) === 1 };
}

export function formatTraceparent(c: TraceContext): string {
  return `00-${c.traceId}-${c.spanId}-${c.sampled ? '01' : '00'}`;
}

export function createTracer(exporter: SpanExporter, o: { sampleRate?: number; now?: () => number } = {}) {
  const now = o.now ?? (() => performance.now() + performance.timeOrigin);
  return {
    start: (name: string, parent?: TraceContext | null, attributes: Span['attributes'] = {}) => {
      const span: Span = {
        traceId: parent?.traceId ?? hex(16),
        spanId: hex(8),
        parentSpanId: parent?.spanId,
        sampled: parent?.sampled ?? Math.random() < (o.sampleRate ?? 1),
        name,
        start: now(),
        attributes: { ...attributes },
        status: 'unset',
      };
      return {
        span,
        set: (k: string, v: string | number | boolean) => {
          span.attributes[k] = v;
        },
        end: (status: Span['status'] = 'ok') => {
          span.end = now();
          span.status = status;
          if (span.sampled) exporter(span);
        },
      };
    },
  };
}
