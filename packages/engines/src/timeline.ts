/** Schedules: planned versus actual progress, variance, forecasts and milestone status. */

const DAY = 86400000;

export interface Schedule {
  start: Date;
  end: Date;
}

/** Linear planned progress (0–100) at a date. */
export function plannedProgress(s: Schedule, at: Date): number {
  const total = s.end.getTime() - s.start.getTime();
  if (total <= 0) return 100;
  return Math.round(Math.min(100, Math.max(0, ((at.getTime() - s.start.getTime()) / total) * 100)) * 10) / 10;
}

export interface ScheduleHealth {
  planned: number;
  actual: number;
  /** Actual minus planned, in percentage points. Negative is behind. */
  variance: number;
  /** Forecast finish at the current pace, or null before any progress. */
  forecastEnd: Date | null;
  /** Forecast days late (positive) or early (negative). */
  forecastDelayDays: number | null;
  status: 'notStarted' | 'onTrack' | 'atRisk' | 'late' | 'done';
}

/** `atRisk` when more than `tolerance` points behind plan. */
export function scheduleHealth(s: Schedule, actual: number, at: Date, tolerance = 5): ScheduleHealth {
  const planned = plannedProgress(s, at);
  const variance = Math.round((actual - planned) * 10) / 10;
  const elapsed = at.getTime() - s.start.getTime();
  const forecastEnd =
    actual > 0 && elapsed > 0 ? new Date(s.start.getTime() + elapsed * (100 / actual)) : null;
  const forecastDelayDays = forecastEnd ? Math.round((forecastEnd.getTime() - s.end.getTime()) / DAY) : null;
  const status: ScheduleHealth['status'] =
    actual >= 100
      ? 'done'
      : at < s.start
        ? 'notStarted'
        : at > s.end
          ? 'late'
          : variance < -tolerance
            ? 'atRisk'
            : 'onTrack';
  return { planned, actual, variance, forecastEnd, forecastDelayDays, status };
}

export interface Milestone {
  id: string;
  label: { ar: string; en: string };
  due: Date;
  doneAt?: Date | null | undefined;
}

export function milestoneStatus(
  m: Milestone,
  now: Date,
): 'done' | 'doneLate' | 'overdue' | 'dueSoon' | 'upcoming' {
  if (m.doneAt) return m.doneAt <= m.due ? 'done' : 'doneLate';
  if (now > m.due) return 'overdue';
  return m.due.getTime() - now.getTime() <= 7 * DAY ? 'dueSoon' : 'upcoming';
}
