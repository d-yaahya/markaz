/** Session lifetime rules: idle timeout, absolute timeout and when to refresh. */

export interface SessionPolicy {
  idleMinutes: number;
  absoluteHours: number;
  /** Refresh the access token when less than this remains. */
  refreshBeforeMinutes: number;
}

export const defaultSessionPolicy: SessionPolicy = {
  idleMinutes: 30,
  absoluteHours: 12,
  refreshBeforeMinutes: 5,
};

export interface SessionTimes {
  startedAt: Date;
  lastSeenAt: Date;
  accessExpiresAt: Date;
}

export type SessionState = 'active' | 'refresh' | 'idle' | 'expired';

export function sessionState(
  s: SessionTimes,
  now: Date = new Date(),
  p: SessionPolicy = defaultSessionPolicy,
): SessionState {
  const t = now.getTime();
  if (t - s.startedAt.getTime() >= p.absoluteHours * 3600000) return 'expired';
  if (t - s.lastSeenAt.getTime() >= p.idleMinutes * 60000) return 'idle';
  if (s.accessExpiresAt.getTime() - t <= p.refreshBeforeMinutes * 60000) return 'refresh';
  return 'active';
}
