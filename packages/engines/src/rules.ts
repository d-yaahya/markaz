/** Rules and scoring: declarative conditions over facts, and weighted scores with grade bands. */

export type Op = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'contains' | 'exists';

export type Condition =
  | { all: readonly Condition[] }
  | { any: readonly Condition[] }
  | { not: Condition }
  | { fact: string; op: Op; value?: unknown };

function get(facts: Record<string, unknown>, path: string): unknown {
  let v: unknown = facts;
  for (const k of path.split('.'))
    v = typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[k] : undefined;
  return v;
}

export function evaluate(condition: Condition, facts: Record<string, unknown>): boolean {
  if ('all' in condition) return condition.all.every((c) => evaluate(c, facts));
  if ('any' in condition) return condition.any.some((c) => evaluate(c, facts));
  if ('not' in condition) return !evaluate(condition.not, facts);
  const v = get(facts, condition.fact);
  const x = condition.value;
  switch (condition.op) {
    case 'eq':
      return v === x;
    case 'ne':
      return v !== x;
    case 'gt':
      return typeof v === 'number' && typeof x === 'number' && v > x;
    case 'gte':
      return typeof v === 'number' && typeof x === 'number' && v >= x;
    case 'lt':
      return typeof v === 'number' && typeof x === 'number' && v < x;
    case 'lte':
      return typeof v === 'number' && typeof x === 'number' && v <= x;
    case 'in':
      return Array.isArray(x) && x.includes(v);
    case 'contains':
      return Array.isArray(v)
        ? v.includes(x)
        : typeof v === 'string' && typeof x === 'string' && v.includes(x);
    case 'exists':
      return v !== undefined && v !== null;
  }
}

export interface Rule<A> {
  id: string;
  when: Condition;
  then: A;
}

/** Actions of every rule whose condition holds, in order. */
export function runRules<A>(rules: readonly Rule<A>[], facts: Record<string, unknown>): A[] {
  return rules.filter((r) => evaluate(r.when, facts)).map((r) => r.then);
}

export interface ScoreComponent {
  key: string;
  weight: number;
  label: { ar: string; en: string };
}

export interface Grade {
  key: string;
  min: number;
  label: { ar: string; en: string };
  tone: 'success' | 'info' | 'warning' | 'danger';
}

export interface ScoreModel {
  components: readonly ScoreComponent[];
  grades: readonly Grade[];
  /** Below this many samples there is not enough data to score. */
  minSamples?: number | undefined;
}

export interface ScoreResult {
  score: number;
  grade: Grade;
  breakdown: { key: string; value: number; weighted: number }[];
}

export function defineScoreModel(model: ScoreModel): ScoreModel {
  const total = model.components.reduce((s, c) => s + c.weight, 0);
  if (Math.abs(total - 100) > 1e-9) throw new Error(`Weights must sum to 100, got ${String(total)}`);
  return { ...model, grades: [...model.grades].sort((a, b) => b.min - a.min) };
}

/** Values are 0–100 per component. Returns null when there isn't enough data. */
export function score(
  model: ScoreModel,
  values: Record<string, number>,
  samples = Infinity,
): ScoreResult | null {
  if (samples < (model.minSamples ?? 0)) return null;
  const breakdown = model.components.map((c) => {
    const value = values[c.key];
    if (value === undefined) throw new Error(`Missing value for "${c.key}"`);
    return { key: c.key, value, weighted: (value * c.weight) / 100 };
  });
  const s = Math.round(breakdown.reduce((sum, b) => sum + b.weighted, 0));
  const grade = model.grades.find((g) => s >= g.min) ?? model.grades[model.grades.length - 1];
  if (!grade) throw new Error('Score model has no grades');
  return { score: s, grade, breakdown };
}
