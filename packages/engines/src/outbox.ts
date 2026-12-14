/**
 * Offline sync: changes made without a connection wait in an outbox on the
 * device and are sent in order, each with an idempotency key so a retry never
 * applies twice.
 */
import { toAppError, type KeyValueStorage } from '@markaz/core';

export interface OutboxItem<P = unknown> {
  id: string;
  /** e.g. `POST /requests`. */
  operation: string;
  payload: P;
  createdAt: string;
  attempts: number;
  lastError?: string | undefined;
}

export interface FlushResult {
  sent: number;
  remaining: number;
  /** Items the server rejected permanently (e.g. validation); show them to the user. */
  rejected: OutboxItem[];
}

const KEY = 'markaz.outbox';

export function createOutbox(storage: KeyValueStorage, now: () => Date = () => new Date()) {
  const read = async (): Promise<OutboxItem[]> =>
    JSON.parse((await storage.get(KEY)) ?? '[]') as OutboxItem[];
  const write = (items: OutboxItem[]): Promise<void> => storage.set(KEY, JSON.stringify(items));

  return {
    add: async <P>(operation: string, payload: P): Promise<OutboxItem<P>> => {
      const item: OutboxItem<P> = {
        id: crypto.randomUUID(),
        operation,
        payload,
        createdAt: now().toISOString(),
        attempts: 0,
      };
      await write([...(await read()), item]);
      return item;
    },
    list: read,
    /**
     * Sends items in order. Stops at the first transient failure (keeps order);
     * permanent failures are moved to `rejected`.
     */
    flush: async (send: (item: OutboxItem) => Promise<void>): Promise<FlushResult> => {
      const items = await read();
      const rejected: OutboxItem[] = [];
      let sent = 0;
      while (items.length > 0) {
        const item = items[0];
        if (!item) break;
        try {
          await send(item);
          items.shift();
          sent++;
        } catch (e) {
          const error = toAppError(e);
          item.attempts++;
          item.lastError = error.code;
          if (error.retryable || error.code === 'internal') break;
          rejected.push(item);
          items.shift();
        }
      }
      await write(items);
      return { sent, remaining: items.length, rejected };
    },
  };
}

export type ConflictStrategy = 'serverWins' | 'clientWins' | 'newestWins';

/** Resolves a record changed on both sides. Fields only one side changed are always kept. */
export function resolveConflict<T extends Record<string, unknown>>(
  base: T,
  local: T,
  remote: T,
  strategy: ConflictStrategy,
  times?: { local: Date; remote: Date },
): T {
  const out: Record<string, unknown> = { ...remote };
  const clientWins =
    strategy === 'clientWins' ||
    (strategy === 'newestWins' && times !== undefined && times.local > times.remote);
  for (const k of Object.keys(local)) {
    const localChanged = JSON.stringify(local[k]) !== JSON.stringify(base[k]);
    const remoteChanged = JSON.stringify(remote[k]) !== JSON.stringify(base[k]);
    if (localChanged && (!remoteChanged || clientWins)) out[k] = local[k];
  }
  return out as T;
}
