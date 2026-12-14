/** Forward-only SQL migrations with checksums, run one transaction each under an advisory lock. */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SqlClient } from './client.ts';
import { sql } from './sql.ts';

export interface Migration {
  /** Sortable id, e.g. `0003_requests`. */
  id: string;
  sql: string;
}

/** Functions every markaz table relies on. Always the first migration. */
export const baseMigration: Migration = {
  id: '0000_markaz_base',
  sql: `
create or replace function markaz_current_tenant() returns uuid
  language sql stable
  as $$ select nullif(current_setting('markaz.tenant_id', true), '')::uuid $$;

create or replace function markaz_current_actor() returns uuid
  language sql stable
  as $$ select nullif(current_setting('markaz.actor_id', true), '')::uuid $$;

create or replace function markaz_touch() returns trigger
  language plpgsql
  as $$
begin
  new.updated_at := now();
  new.version := old.version + 1;
  new.updated_by := coalesce(markaz_current_actor(), new.updated_by);
  return new;
end $$;
`,
};

const checksum = (s: string): string =>
  createHash('sha256').update(s.replace(/\r\n/g, '\n').trim()).digest('hex');

export async function loadMigrations(dir: string): Promise<Migration[]> {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();
  return Promise.all(
    files.map(async (f) => ({ id: f.replace(/\.sql$/, ''), sql: await readFile(join(dir, f), 'utf8') })),
  );
}

export interface MigrateResult {
  applied: string[];
  skipped: string[];
}

export async function migrate(client: SqlClient, migrations: readonly Migration[]): Promise<MigrateResult> {
  const ids = migrations.map((m) => m.id);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate migration ids');
  const sorted = [...migrations].sort((a, b) => a.id.localeCompare(b.id));

  return client.transaction(async (tx) => {
    await tx.query(`select pg_advisory_xact_lock(hashtext('markaz_migrations'))`);
    await tx.query(`create table if not exists markaz_migrations (
      id text primary key,
      checksum text not null,
      applied_at timestamptz not null default now()
    )`);
    const done = new Map(
      (
        await tx.query<{ id: string; checksum: string }>('select id, checksum from markaz_migrations')
      ).rows.map((r) => [r.id, r.checksum]),
    );
    const result: MigrateResult = { applied: [], skipped: [] };
    for (const m of sorted) {
      const sum = checksum(m.sql);
      const previous = done.get(m.id);
      if (previous !== undefined) {
        if (previous !== sum)
          throw new Error(`Migration ${m.id} was changed after it was applied. Add a new migration instead.`);
        result.skipped.push(m.id);
        continue;
      }
      await tx.transaction(async (inner) => {
        await inner.execute(m.sql);
        await inner.query(sql`insert into markaz_migrations (id, checksum) values (${m.id}, ${sum})`);
      });
      result.applied.push(m.id);
    }
    return result;
  });
}
