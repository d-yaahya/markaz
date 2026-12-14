/** A durable job queue in PostgreSQL (FOR UPDATE SKIP LOCKED): no extra infrastructure, safe with many workers. */
import { sql, type Migration, type SqlClient } from '@markaz/db';
import { retryAt, type EnqueueOptions, type Job, type JobHandler, type Queue } from '../queue.ts';

export const queueMigration: Migration = {
  id: '0200_markaz_jobs',
  sql: `
create table markaz_jobs (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  payload jsonb not null,
  key text unique,
  attempts int not null default 0,
  max_attempts int not null default 5,
  run_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  dead boolean not null default false,
  created_at timestamptz not null default now()
);
create index markaz_jobs_due on markaz_jobs (run_at) where not dead;
`,
};

interface JobRow {
  id: string;
  type: string;
  payload: unknown;
  attempts: number;
  max_attempts: number;
  run_at: Date;
  last_error: string | null;
}

const toJob = (r: JobRow): Job => ({
  id: r.id,
  type: r.type,
  payload: r.payload,
  attempts: r.attempts,
  maxAttempts: r.max_attempts,
  runAt: new Date(r.run_at),
  ...(r.last_error ? { lastError: r.last_error } : {}),
});

export function createPgQueue(client: SqlClient, o: { lockSeconds?: number } = {}): Queue {
  const lock = o.lockSeconds ?? 300;
  return {
    enqueue: async (type, payload, opts: EnqueueOptions = {}) => {
      const r = await client.query<{ id: string }>(sql`
        insert into markaz_jobs (type, payload, key, max_attempts, run_at)
        values (${type}, ${JSON.stringify(payload)}::jsonb, ${opts.key ?? null}, ${opts.maxAttempts ?? 5}, now() + make_interval(secs => ${(opts.delayMs ?? 0) / 1000}))
        on conflict (key) do nothing returning id`);
      return r.rows[0]?.id ?? null;
    },
    work: async (handlers: Record<string, JobHandler>, limit = 10) => {
      const claimed = await client.transaction(async (tx) => {
        const r = await tx.query<JobRow>(sql`
          update markaz_jobs set locked_until = now() + make_interval(secs => ${lock}), attempts = attempts + 1
          where id in (
            select id from markaz_jobs
            where not dead and run_at <= now() and (locked_until is null or locked_until < now())
            order by run_at limit ${limit} for update skip locked)
          returning id, type, payload, attempts, max_attempts, run_at, last_error`);
        return r.rows.map(toJob);
      });
      for (const job of claimed) {
        try {
          const handler = handlers[job.type];
          if (!handler) throw new Error(`No handler for "${job.type}"`);
          await handler(job);
          await client.query(sql`delete from markaz_jobs where id = ${job.id}`);
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          await client.query(
            job.attempts >= job.maxAttempts
              ? sql`update markaz_jobs set dead = true, last_error = ${message}, locked_until = null where id = ${job.id}`
              : sql`update markaz_jobs set run_at = ${retryAt(job, new Date())}, last_error = ${message}, locked_until = null where id = ${job.id}`,
          );
        }
      }
      return claimed.length;
    },
    dead: async () =>
      (await client.query<JobRow>(sql`select * from markaz_jobs where dead order by created_at`)).rows.map(
        toJob,
      ),
  };
}
