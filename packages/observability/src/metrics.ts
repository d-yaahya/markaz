/** Counters, gauges and histograms with Prometheus text exposition. */

type Labels = Record<string, string>;
const key = (labels: Labels): string => JSON.stringify(Object.entries(labels).sort());
const fmtLabels = (labels: Labels, extra: Labels = {}): string => {
  const all = Object.entries({ ...labels, ...extra });
  return all.length ? `{${all.map(([k, v]) => `${k}="${v.replace(/["\\\n]/g, '\\$&')}"`).join(',')}}` : '';
};

interface Series {
  labels: Labels;
  value: number;
  buckets?: number[];
  sum?: number;
  count?: number;
}

interface Metric {
  name: string;
  help: string;
  type: 'counter' | 'gauge' | 'histogram';
  bounds?: readonly number[];
  series: Map<string, Series>;
}

export const defaultBuckets = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10] as const;

export function createMetrics() {
  const metrics = new Map<string, Metric>();
  const register = (name: string, help: string, type: Metric['type'], bounds?: readonly number[]): Metric => {
    if (!/^[a-zA-Z_:][a-zA-Z0-9_:]*$/.test(name)) throw new Error(`Invalid metric name "${name}"`);
    const existing = metrics.get(name);
    if (existing) return existing;
    const m: Metric = { name, help, type, ...(bounds ? { bounds } : {}), series: new Map() };
    metrics.set(name, m);
    return m;
  };
  const series = (m: Metric, labels: Labels): Series => {
    const k = key(labels);
    let s = m.series.get(k);
    if (!s) {
      s = { labels, value: 0, ...(m.bounds ? { buckets: m.bounds.map(() => 0), sum: 0, count: 0 } : {}) };
      m.series.set(k, s);
    }
    return s;
  };
  return {
    counter: (name: string, help: string) => {
      const m = register(name, help, 'counter');
      return { inc: (labels: Labels = {}, by = 1) => void (series(m, labels).value += by) };
    },
    gauge: (name: string, help: string) => {
      const m = register(name, help, 'gauge');
      return { set: (value: number, labels: Labels = {}) => void (series(m, labels).value = value) };
    },
    histogram: (name: string, help: string, bounds: readonly number[] = defaultBuckets) => {
      const m = register(name, help, 'histogram', bounds);
      return {
        observe: (value: number, labels: Labels = {}) => {
          const s = series(m, labels);
          bounds.forEach((b, i) => {
            if (value <= b && s.buckets) s.buckets[i] = (s.buckets[i] ?? 0) + 1;
          });
          s.sum = (s.sum ?? 0) + value;
          s.count = (s.count ?? 0) + 1;
        },
      };
    },
    /** Prometheus text format, for a `/metrics` endpoint. */
    toPrometheus: (): string => {
      const out: string[] = [];
      for (const m of metrics.values()) {
        out.push(`# HELP ${m.name} ${m.help}`, `# TYPE ${m.name} ${m.type}`);
        for (const s of m.series.values()) {
          if (m.type !== 'histogram') out.push(`${m.name}${fmtLabels(s.labels)} ${String(s.value)}`);
          else {
            (m.bounds ?? []).forEach((b, i) =>
              out.push(
                `${m.name}_bucket${fmtLabels(s.labels, { le: String(b) })} ${String(s.buckets?.[i] ?? 0)}`,
              ),
            );
            out.push(`${m.name}_bucket${fmtLabels(s.labels, { le: '+Inf' })} ${String(s.count ?? 0)}`);
            out.push(
              `${m.name}_sum${fmtLabels(s.labels)} ${String(s.sum ?? 0)}`,
              `${m.name}_count${fmtLabels(s.labels)} ${String(s.count ?? 0)}`,
            );
          }
        }
      }
      return out.join('\n') + '\n';
    },
  };
}
