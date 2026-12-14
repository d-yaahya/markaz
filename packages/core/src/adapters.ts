/**
 * Platform adapters (ADR-0009). Logic depends on these interfaces; each
 * platform (web, server, React Native) supplies an implementation.
 */

export interface KeyValueStorage {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
  keys: () => Promise<string[]>;
}

/** Same contract, backed by the OS keychain/keystore on mobile. Never use plain storage for tokens. */
export type SecureStorage = KeyValueStorage;

export interface NetworkStatus {
  isOnline: () => boolean;
  subscribe: (listener: (online: boolean) => void) => () => void;
}

export interface Clock {
  now: () => Date;
}

export const systemClock: Clock = { now: () => new Date() };

export function fixedClock(at: Date | string): Clock & { advance: (ms: number) => void } {
  let t = new Date(at).getTime();
  return {
    now: () => new Date(t),
    advance: (ms) => {
      t += ms;
    },
  };
}

export function createMemoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const map = new Map(Object.entries(initial));
  return {
    get: (key) => Promise.resolve(map.get(key) ?? null),
    set: (key, value) => {
      map.set(key, value);
      return Promise.resolve();
    },
    remove: (key) => {
      map.delete(key);
      return Promise.resolve();
    },
    keys: () => Promise.resolve([...map.keys()]),
  };
}

export function alwaysOnline(): NetworkStatus {
  return { isOnline: () => true, subscribe: () => () => undefined };
}

/** Random UUID v4 from the platform's Web Crypto. */
export function randomId(): string {
  return crypto.randomUUID();
}
