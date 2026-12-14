/**
 * Error tracking, consent-aware product analytics, usage metering and
 * security monitoring. Each sends to a transport you choose (your own
 * endpoint, a self-hosted tool or a vendor), so data residency stays your call.
 */
import { hash32 } from '@markaz/core';
import { redact } from '@markaz/auth';

export interface ErrorEvent {
  fingerprint: string;
  name: string;
  message: string;
  stack?: string | undefined;
  context: Record<string, unknown>;
  at: string;
  count: number;
}

/** Groups identical errors by fingerprint and reports each at most once per window. */
export function createErrorTracker(
  send: (e: ErrorEvent) => void,
  o: { windowMs?: number; now?: () => number } = {},
) {
  const seen = new Map<string, { at: number; count: number }>();
  const now = o.now ?? Date.now;
  return {
    capture: (error: unknown, context: Record<string, unknown> = {}) => {
      const e = error instanceof Error ? error : new Error(String(error));
      const frame = e.stack?.split('\n')[1]?.trim() ?? '';
      const fingerprint = hash32(`${e.name}|${e.message.replace(/\d+/g, 'N')}|${frame}`).toString(16);
      const prev = seen.get(fingerprint);
      const t = now();
      if (prev && t - prev.at < (o.windowMs ?? 60000)) {
        prev.count++;
        return;
      }
      seen.set(fingerprint, { at: t, count: 1 });
      send({
        fingerprint,
        name: e.name,
        message: e.message,
        stack: e.stack,
        context: redact(context),
        at: new Date(t).toISOString(),
        count: (prev?.count ?? 0) + 1,
      });
    },
  };
}

export interface TrackedEvent {
  name: string;
  props: Record<string, string | number | boolean>;
  at: string;
  anonymousId: string;
}

/** Analytics that records nothing without consent and never sends personal fields. */
export function createAnalytics(o: {
  consent: () => boolean;
  send: (batch: TrackedEvent[]) => Promise<void>;
  anonymousId: string;
  batchSize?: number;
}) {
  let queue: TrackedEvent[] = [];
  const blocked = /phone|email|name|national|id$/i;
  const flush = async (): Promise<void> => {
    if (queue.length === 0) return;
    const batch = queue;
    queue = [];
    await o.send(batch);
  };
  return {
    track: async (name: string, props: Record<string, string | number | boolean> = {}) => {
      if (!o.consent()) return;
      queue.push({
        name,
        props: Object.fromEntries(Object.entries(props).filter(([k]) => !blocked.test(k))),
        at: new Date().toISOString(),
        anonymousId: o.anonymousId,
      });
      if (queue.length >= (o.batchSize ?? 20)) await flush();
    },
    flush,
    pending: () => queue.length,
  };
}

/** Counts usage per tenant, metric and UTC day (API calls, storage, SMS sent…), for quotas and billing. */
export function createUsageMeter() {
  const counts = new Map<string, number>();
  return {
    add: (tenantId: string, metric: string, amount = 1, at: Date = new Date()) => {
      const k = `${tenantId}|${metric}|${at.toISOString().slice(0, 10)}`;
      counts.set(k, (counts.get(k) ?? 0) + amount);
    },
    snapshot: () =>
      [...counts].map(([k, value]) => {
        const [tenantId = '', metric = '', day = ''] = k.split('|');
        return { tenantId, metric, day, value };
      }),
    total: (tenantId: string, metric: string) =>
      [...counts].filter(([k]) => k.startsWith(`${tenantId}|${metric}|`)).reduce((s, [, v]) => s + v, 0),
  };
}

export interface SecurityRule {
  event: string;
  threshold: number;
  windowMs: number;
  severity: 'warning' | 'critical';
}

export const defaultSecurityRules: SecurityRule[] = [
  { event: 'auth.failed', threshold: 5, windowMs: 15 * 60000, severity: 'warning' },
  { event: 'auth.failed', threshold: 20, windowMs: 15 * 60000, severity: 'critical' },
  { event: 'access.denied', threshold: 10, windowMs: 5 * 60000, severity: 'warning' },
  { event: 'otp.failed', threshold: 5, windowMs: 10 * 60000, severity: 'warning' },
];

/** Raises an alert when an event repeats for the same key (user, IP) beyond a threshold. */
export function createSecurityMonitor(
  alert: (a: { rule: SecurityRule; key: string; count: number }) => void,
  rules: readonly SecurityRule[] = defaultSecurityRules,
  now: () => number = Date.now,
) {
  const events = new Map<string, number[]>();
  return {
    record: (event: string, key: string) => {
      const t = now();
      const k = `${event}|${key}`;
      const list = (events.get(k) ?? []).filter((x) => t - x < Math.max(...rules.map((r) => r.windowMs)));
      list.push(t);
      events.set(k, list);
      for (const rule of rules.filter((r) => r.event === event)) {
        const count = list.filter((x) => t - x < rule.windowMs).length;
        if (count === rule.threshold) alert({ rule, key, count });
      }
    },
  };
}
