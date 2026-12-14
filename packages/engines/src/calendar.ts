/**
 * Working-time calendars for SLAs and escalations. Defaults: Sunday–Thursday,
 * 08:00–16:00, UTC+3 (Saudi Arabia has no daylight saving time).
 */

export interface WorkCalendar {
  /** Minutes east of UTC. */
  utcOffsetMinutes: number;
  /** 0 = Sunday. */
  workDays: readonly number[];
  startHour: number;
  endHour: number;
  /** Local dates (YYYY-MM-DD) that are not working days. */
  holidays?: readonly string[] | undefined;
}

export const saudiWorkCalendar: WorkCalendar = {
  utcOffsetMinutes: 180,
  workDays: [0, 1, 2, 3, 4],
  startHour: 8,
  endHour: 16,
};

export const alwaysOpen: WorkCalendar = {
  utcOffsetMinutes: 0,
  workDays: [0, 1, 2, 3, 4, 5, 6],
  startHour: 0,
  endHour: 24,
};

const MIN = 60000;

function local(t: number, cal: WorkCalendar): Date {
  return new Date(t + cal.utcOffsetMinutes * MIN);
}

function isWorkDay(t: number, cal: WorkCalendar): boolean {
  const d = local(t, cal);
  return cal.workDays.includes(d.getUTCDay()) && !(cal.holidays ?? []).includes(d.toISOString().slice(0, 10));
}

/** Working milliseconds left in the local day containing `t`, and when that day's work window opens. */
function windowOf(t: number, cal: WorkCalendar): { open: number; close: number } {
  const d = local(t, cal);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - cal.utcOffsetMinutes * MIN;
  return { open: midnight + cal.startHour * 60 * MIN, close: midnight + cal.endHour * 60 * MIN };
}

/** Adds working hours to a start time. */
export function addWorkingHours(start: Date, hours: number, cal: WorkCalendar = saudiWorkCalendar): Date {
  let t = start.getTime();
  let remaining = hours * 60 * MIN;
  for (let guard = 0; guard < 3660; guard++) {
    if (isWorkDay(t, cal)) {
      const { open, close } = windowOf(t, cal);
      const from = Math.max(t, open);
      if (from < close) {
        const take = Math.min(remaining, close - from);
        remaining -= take;
        if (remaining <= 0) return new Date(from + take);
      }
    }
    t = windowOf(t, cal).open + 24 * 60 * MIN;
    t = windowOf(t, cal).open - cal.startHour * 60 * MIN;
  }
  throw new Error('Calendar has no working time');
}

/** Working hours between two instants. */
export function workingHoursBetween(a: Date, b: Date, cal: WorkCalendar = saudiWorkCalendar): number {
  let t = a.getTime();
  const end = b.getTime();
  let total = 0;
  while (t < end) {
    const { open, close } = windowOf(t, cal);
    if (isWorkDay(t, cal)) total += Math.max(0, Math.min(close, end) - Math.max(open, t));
    t = open - cal.startHour * 60 * MIN + 24 * 60 * MIN;
  }
  return total / (60 * MIN);
}
