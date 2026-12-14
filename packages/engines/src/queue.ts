/** Background jobs: one interface, an in-memory queue here and a PostgreSQL queue in `./server`. */
import { backoffDelay } from '@markaz/core';

export interface Job<P = unknown> {
  id: string;
  type: string;
  payload: P;
  attempts: number;
  maxAttempts: number;
  runAt: Date;
  lastError?: string | undefined;
}

export interface EnqueueOptions {
  delayMs?: number | undefined;
  maxAttempts?: number | undefined;
  /** De-duplicates: a second job with the same key is ignored while the first exists. */
  key?: string | undefined;
}

export type JobHandler = (job: Job) => Promise<void>;

export interface Queue {
  enqueue: (type: string, payload: unknown, options?: EnqueueOptions) => Promise<string | null>;
  /** Runs due jobs once; returns how many ran. Call it on a timer or in a worker loop. */
  work: (handlers: Record<string, JobHandler>, limit?: number) => Promise<number>;
  /** Jobs that used all their attempts. */
  dead: () => Promise<Job[]>;
}

export function retryAt(job: Job, now: Date): Date {
  return new Date(
    now.getTime() + backoffDelay(job.attempts, { minDelayMs: 1000, maxDelayMs: 3600000, jitter: false }),
  );
}

export function createMemoryQueue(now: () => Date = () => new Date()): Queue & { size: () => number } {
  const jobs: Job[] = [];
  const deadJobs: Job[] = [];
  const keys = new Map<string, string>();
  return {
    size: () => jobs.length,
    enqueue: (type, payload, o = {}) => {
      if (o.key && keys.has(o.key)) return Promise.resolve(null);
      const id = crypto.randomUUID();
      if (o.key) keys.set(o.key, id);
      jobs.push({
        id,
        type,
        payload,
        attempts: 0,
        maxAttempts: o.maxAttempts ?? 5,
        runAt: new Date(now().getTime() + (o.delayMs ?? 0)),
      });
      return Promise.resolve(id);
    },
    work: async (handlers, limit = 100) => {
      const due = jobs.filter((j) => j.runAt <= now()).slice(0, limit);
      for (const job of due) {
        const handler = handlers[job.type];
        jobs.splice(jobs.indexOf(job), 1);
        job.attempts++;
        try {
          if (!handler) throw new Error(`No handler for "${job.type}"`);
          await handler(job);
          for (const [k, v] of keys) if (v === job.id) keys.delete(k);
        } catch (e) {
          job.lastError = e instanceof Error ? e.message : String(e);
          if (job.attempts >= job.maxAttempts) deadJobs.push(job);
          else jobs.push({ ...job, runAt: retryAt(job, now()) });
        }
      }
      return due.length;
    },
    dead: () => Promise.resolve([...deadJobs]),
  };
}
