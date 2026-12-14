/** In-memory LRU cache with TTL and in-flight de-duplication. Swap for a shared store via `CacheStore`. */

export interface CacheStore<V> {
  get: (key: string) => Promise<V | undefined>;
  set: (key: string, value: V, ttlMs?: number) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export interface CacheOptions {
  max?: number | undefined;
  ttlMs?: number | undefined;
  now?: (() => number) | undefined;
}

export interface Cache<V> {
  get: (key: string) => V | undefined;
  set: (key: string, value: V, ttlMs?: number) => void;
  has: (key: string) => boolean;
  delete: (key: string) => boolean;
  clear: () => void;
  readonly size: number;
  /** Returns the cached value or loads it once, even under concurrent calls. */
  getOrLoad: (key: string, load: () => Promise<V>, ttlMs?: number) => Promise<V>;
  /** Async view, so code can depend on `CacheStore` and swap implementations. */
  store: CacheStore<V>;
}

export function createCache<V>(options: CacheOptions = {}): Cache<V> {
  const max = options.max ?? 1000;
  const now = options.now ?? Date.now;
  const map = new Map<string, { value: V; expires: number }>();
  const inflight = new Map<string, Promise<V>>();

  const get = (key: string): V | undefined => {
    const entry = map.get(key);
    if (!entry) return undefined;
    if (entry.expires <= now()) {
      map.delete(key);
      return undefined;
    }
    map.delete(key);
    map.set(key, entry);
    return entry.value;
  };

  const set = (key: string, value: V, ttlMs = options.ttlMs ?? Infinity): void => {
    map.delete(key);
    map.set(key, { value, expires: now() + ttlMs });
    while (map.size > max) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
  };

  return {
    get,
    set,
    has: (key) => get(key) !== undefined,
    delete: (key) => map.delete(key),
    clear: () => {
      map.clear();
    },
    get size() {
      return map.size;
    },
    getOrLoad: async (key, load, ttlMs) => {
      const hit = get(key);
      if (hit !== undefined) return hit;
      const pending = inflight.get(key);
      if (pending) return pending;
      const p = load()
        .then((v) => {
          set(key, v, ttlMs);
          return v;
        })
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
      return p;
    },
    store: {
      get: (key) => Promise.resolve(get(key)),
      set: (key, value, ttlMs) => {
        set(key, value, ttlMs);
        return Promise.resolve();
      },
      delete: (key) => {
        map.delete(key);
        return Promise.resolve();
      },
    },
  };
}
