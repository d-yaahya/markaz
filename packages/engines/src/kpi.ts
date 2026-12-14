/** KPIs, summaries and threshold alerts over plain rows, for dashboards and reports. */

export type Aggregate = 'count' | 'sum' | 'avg' | 'min' | 'max' | 'ratio';

export interface KpiDef<R> {
  id: string;
  label: { ar: string; en: string };
  aggregate: Aggregate;
  /** Value to aggregate (not needed for `count`). */
  value?: ((row: R) => number | null | undefined) | undefined;
  /** Rows to include. */
  where?: ((row: R) => boolean) | undefined;
  /** For `ratio`: share of included rows matching this, 0–100. */
  numerator?: ((row: R) => boolean) | undefined;
  target?: number | undefined;
  /** Whether higher values are better. Default true. */
  higherIsBetter?: boolean | undefined;
  unit?: string | undefined;
}

export interface KpiResult {
  id: string;
  value: number | null;
  target?: number | undefined;
  status: 'good' | 'warning' | 'bad' | 'none';
}

export function aggregate<R>(
  rows: readonly R[],
  def: Pick<KpiDef<R>, 'aggregate' | 'value' | 'where' | 'numerator'>,
): number | null {
  const included = def.where ? rows.filter(def.where) : rows;
  if (def.aggregate === 'count') return included.length;
  if (def.aggregate === 'ratio')
    return included.length
      ? Math.round((included.filter(def.numerator ?? (() => false)).length / included.length) * 1000) / 10
      : null;
  const values = included
    .map((r) => def.value?.(r))
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (values.length === 0) return null;
  switch (def.aggregate) {
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'avg':
      return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) / 100;
    case 'min':
      return Math.min(...values);
    case 'max':
      return Math.max(...values);
  }
}

/** `warning` within 10% of the target on the wrong side, `bad` beyond. */
export function computeKpi<R>(rows: readonly R[], def: KpiDef<R>): KpiResult {
  const value = aggregate(rows, def);
  if (value === null || def.target === undefined)
    return { id: def.id, value, target: def.target, status: 'none' };
  const better = def.higherIsBetter ?? true;
  const gap = better ? value - def.target : def.target - value;
  const status = gap >= 0 ? 'good' : Math.abs(gap) <= Math.abs(def.target) * 0.1 ? 'warning' : 'bad';
  return { id: def.id, value, target: def.target, status };
}

/** Group-by with measures, for report tables. */
export function summarize<R>(
  rows: readonly R[],
  by: (row: R) => string,
  measures: Record<string, Pick<KpiDef<R>, 'aggregate' | 'value' | 'where' | 'numerator'>>,
): Record<string, Record<string, number | null>> {
  const groups = new Map<string, R[]>();
  for (const r of rows) {
    const k = by(r);
    const list = groups.get(k) ?? [];
    list.push(r);
    groups.set(k, list);
  }
  return Object.fromEntries(
    [...groups].map(([k, list]) => [
      k,
      Object.fromEntries(Object.entries(measures).map(([m, def]) => [m, aggregate(list, def)])),
    ]),
  );
}

export interface AlertRule {
  kpi: string;
  when: 'above' | 'below';
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
}

export function evaluateAlerts(
  results: readonly KpiResult[],
  rules: readonly AlertRule[],
): (AlertRule & { value: number })[] {
  return rules.flatMap((rule) => {
    const v = results.find((r) => r.id === rule.kpi)?.value;
    if (v === null || v === undefined) return [];
    const fired = rule.when === 'above' ? v > rule.threshold : v < rule.threshold;
    return fired ? [{ ...rule, value: v }] : [];
  });
}
