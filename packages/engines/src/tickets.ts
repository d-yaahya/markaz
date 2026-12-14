/** Tickets and requests: a ready state machine, priorities, SLA tracking and escalation. */
import { addWorkingHours, saudiWorkCalendar, workingHoursBetween, type WorkCalendar } from './calendar.ts';
import { defineMachine } from './machine.ts';

export const ticketMachine = defineMachine({
  initial: 'new',
  states: {
    new: { label: { ar: 'جديد', en: 'New' }, tone: 'info' },
    triaged: { label: { ar: 'قيد الفرز', en: 'Triaged' }, tone: 'info' },
    in_progress: { label: { ar: 'قيد المعالجة', en: 'In progress' }, tone: 'warning' },
    waiting: { label: { ar: 'بانتظار معلومات', en: 'Waiting for info' }, tone: 'neutral' },
    resolved: { label: { ar: 'تمت المعالجة', en: 'Resolved' }, tone: 'success' },
    closed: { label: { ar: 'مغلق', en: 'Closed' }, tone: 'neutral', final: true },
    rejected: { label: { ar: 'مرفوض', en: 'Rejected' }, tone: 'danger', final: true },
  },
  transitions: [
    { event: 'triage', from: ['new'], to: 'triaged', permission: 'ticket.triage' },
    { event: 'reject', from: ['new', 'triaged'], to: 'rejected', permission: 'ticket.triage' },
    { event: 'start', from: ['triaged', 'waiting'], to: 'in_progress', permission: 'ticket.work' },
    { event: 'askInfo', from: ['triaged', 'in_progress'], to: 'waiting', permission: 'ticket.work' },
    { event: 'resolve', from: ['in_progress'], to: 'resolved', permission: 'ticket.work' },
    { event: 'reopen', from: ['resolved'], to: 'in_progress' },
    { event: 'close', from: ['resolved'], to: 'closed' },
  ],
});

export type TicketStatus = keyof typeof ticketMachine.def.states;
export type Priority = 'low' | 'normal' | 'high' | 'critical';

export interface SlaTarget {
  /** Working hours to first response. */
  responseHours: number;
  /** Working hours to resolution. */
  resolutionHours: number;
}

export const defaultSla: Record<Priority, SlaTarget> = {
  critical: { responseHours: 2, resolutionHours: 8 },
  high: { responseHours: 4, resolutionHours: 24 },
  normal: { responseHours: 8, resolutionHours: 72 },
  low: { responseHours: 24, resolutionHours: 160 },
};

export type SlaState = 'met' | 'onTrack' | 'atRisk' | 'breached';

export interface SlaReport {
  dueAt: Date;
  state: SlaState;
  /** Share of the allowed working time already used (can exceed 1). */
  used: number;
}

/** `atRisk` once 75% of the allowed working time is used. */
export function slaStatus(
  openedAt: Date,
  hours: number,
  now: Date,
  doneAt?: Date | null,
  cal: WorkCalendar = saudiWorkCalendar,
): SlaReport {
  const dueAt = addWorkingHours(openedAt, hours, cal);
  const end = doneAt ?? now;
  const used = workingHoursBetween(openedAt, end, cal) / hours;
  const state: SlaState = doneAt
    ? doneAt <= dueAt
      ? 'met'
      : 'breached'
    : end > dueAt
      ? 'breached'
      : used >= 0.75
        ? 'atRisk'
        : 'onTrack';
  return { dueAt, state, used: Math.round(used * 100) / 100 };
}

export interface EscalationLevel {
  afterHours: number;
  /** Role to notify, e.g. `supervisor`, `director`. */
  notify: string;
}

/** Levels reached after `openedAt`, in working hours. */
export function escalationsDue(
  openedAt: Date,
  levels: readonly EscalationLevel[],
  now: Date,
  cal: WorkCalendar = saudiWorkCalendar,
): EscalationLevel[] {
  const elapsed = workingHoursBetween(openedAt, now, cal);
  return levels.filter((l) => elapsed >= l.afterHours);
}
