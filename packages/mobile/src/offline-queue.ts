/**
 * Offline queue for mobile: actions taken without a connection (for example a report with
 * photos) are kept in storage and sent, in order, when the device is back online.
 */
import { randomId, type KeyValueStorage, type NetworkStatus } from '@markaz/core';

export interface QueuedAction<P = unknown> {
  id: string;
  type: string;
  payload: P;
  createdAt: string;
  attempts: number;
}

export type SendResult = 'sent' | 'retry' | 'drop';

export interface OfflineQueueOptions {
  storage: KeyValueStorage;
  network: NetworkStatus;
  /** Send one action. 'retry' keeps it (network or 5xx); 'drop' removes it (rejected for good). */
  send: (action: QueuedAction) => Promise<SendResult>;
  maxAttempts?: number | undefined;
  key?: string | undefined;
  now?: (() => Date) | undefined;
}

export function createOfflineQueue(options: OfflineQueueOptions) {
  const key = options.key ?? 'markaz.offline-queue';
  const max = options.maxAttempts ?? 10;
  const now = options.now ?? (() => new Date());
  let flushing: Promise<{ sent: number; remaining: number }> | null = null;

  const read = async (): Promise<QueuedAction[]> => {
    const raw = await options.storage.get(key);
    if (!raw) return [];
    try {
      const v: unknown = JSON.parse(raw);
      return Array.isArray(v) ? (v as QueuedAction[]) : [];
    } catch {
      return [];
    }
  };
  const write = (items: QueuedAction[]) => options.storage.set(key, JSON.stringify(items));

  const flushOnce = async () => {
    const items = await read();
    let sent = 0;
    while (items.length > 0 && options.network.isOnline()) {
      const head = items[0];
      if (!head) break;
      let result: SendResult;
      try {
        result = await options.send(head);
      } catch {
        result = 'retry';
      }
      if (result === 'retry') {
        head.attempts++;
        if (head.attempts >= max) items.shift();
        await write(items);
        break;
      }
      items.shift();
      if (result === 'sent') sent++;
      await write(items);
    }
    return { sent, remaining: items.length };
  };

  const queue = {
    async enqueue(type: string, payload: unknown): Promise<string> {
      const items = await read();
      const id = randomId();
      items.push({ id, type, payload, createdAt: now().toISOString(), attempts: 0 });
      await write(items);
      if (options.network.isOnline()) void queue.flush();
      return id;
    },
    pending: read,
    /** Sends what it can; concurrent calls share one run. */
    flush(): Promise<{ sent: number; remaining: number }> {
      flushing ??= flushOnce().finally(() => {
        flushing = null;
      });
      return flushing;
    },
    /** Flush automatically whenever the device comes back online. Returns an unsubscribe. */
    start(): () => void {
      return options.network.subscribe((online) => {
        if (online) void queue.flush();
      });
    },
  };
  return queue;
}
