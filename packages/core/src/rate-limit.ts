/** Fixed-window rate limiting over a pluggable counter store (memory here; Redis or Postgres in production). */

export interface CounterStore {
  /** Increments the counter for `key` in the window ending at `resetAt`, returning the new count. */
  increment: (key: string, resetAt: number) => Promise<number>;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check: (key: string) => Promise<RateLimitResult>;
}

export function createMemoryCounterStore(now: () => number = Date.now): CounterStore {
  const counts = new Map<string, { count: number; resetAt: number }>();
  return {
    increment: (key, resetAt) => {
      const t = now();
      for (const [k, v] of counts) if (v.resetAt <= t) counts.delete(k);
      const entry = counts.get(key) ?? { count: 0, resetAt };
      entry.count++;
      counts.set(key, entry);
      return Promise.resolve(entry.count);
    },
  };
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  store?: CounterStore | undefined;
  now?: (() => number) | undefined;
}): RateLimiter {
  const now = options.now ?? Date.now;
  const store = options.store ?? createMemoryCounterStore(now);
  return {
    check: async (key) => {
      const t = now();
      const windowStart = Math.floor(t / options.windowMs) * options.windowMs;
      const resetAt = windowStart + options.windowMs;
      const count = await store.increment(`${key}:${String(windowStart)}`, resetAt);
      const allowed = count <= options.limit;
      return {
        allowed,
        limit: options.limit,
        remaining: Math.max(0, options.limit - count),
        resetAt,
        retryAfterSeconds: allowed ? 0 : Math.ceil((resetAt - t) / 1000),
      };
    },
  };
}
