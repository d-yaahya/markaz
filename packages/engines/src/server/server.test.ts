import { PGlite } from '@electric-sql/pglite';
import { baseMigration, fromPglite, migrate } from '@markaz/db';
import { describe, expect, it } from 'vitest';
import { createPgQueue, queueMigration } from './index.ts';

describe('PostgreSQL queue', () => {
  it('runs, retries and dead-letters jobs', async () => {
    const db = fromPglite(await PGlite.create());
    await migrate(db, [baseMigration, queueMigration]);
    const q = createPgQueue(db);
    const ran: unknown[] = [];
    await q.enqueue('ok', { n: 1 });
    expect(await q.enqueue('ok', { n: 2 }, { key: 'once' })).not.toBeNull();
    expect(await q.enqueue('ok', { n: 3 }, { key: 'once' })).toBeNull();
    await q.enqueue('fail', {}, { maxAttempts: 1 });
    const handlers = {
      ok: (j: { payload: unknown }) => {
        ran.push(j.payload);
        return Promise.resolve();
      },
      fail: () => Promise.reject(new Error('nope')),
    };
    expect(await q.work(handlers)).toBe(3);
    expect(ran).toHaveLength(2);
    expect((await q.dead())[0]?.lastError).toBe('nope');
    expect(await q.work(handlers)).toBe(0);
  });
});
