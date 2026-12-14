/** Data lifecycle: archive old rows and anonymize personal data after its retention period. */
import type { SqlClient } from './client.ts';
import { ident, join, sql } from './sql.ts';
import { allColumns, type TableDef } from './table.ts';

/** Moves rows older than `days` (by `column`) into `<table>_archive`. Returns how many moved. */
export async function archiveOlderThan(
  client: SqlClient,
  def: TableDef,
  days: number,
  column = 'created_at',
): Promise<number> {
  const t = ident(def.name);
  const archive = ident(`${def.name}_archive`);
  return client.transaction(async (tx) => {
    await tx.query(sql`create table if not exists ${archive} (like ${t} including defaults)`);
    const r = await tx.query<{ n: number }>(sql`
      with moved as (delete from ${t} where ${ident(column)} < now() - make_interval(days => ${days}) returning *),
      ins as (insert into ${archive} select * from moved returning 1)
      select count(*)::int as n from ins`);
    return r.rows[0]?.n ?? 0;
  });
}

/** Clears personal and sensitive columns (those not required) on rows older than `days`. */
export async function anonymizeOlderThan(
  client: SqlClient,
  def: TableDef,
  days: number,
  column = 'created_at',
): Promise<number> {
  const targets = Object.entries(allColumns(def)).filter(
    ([, c]) => (c.classification === 'personal' || c.classification === 'sensitive') && !c.required,
  );
  if (targets.length === 0) return 0;
  const r = await client.query(sql`
    update ${ident(def.name)} set ${join(targets.map(([n]) => sql`${ident(n)} = null`))}
    where ${ident(column)} < now() - make_interval(days => ${days})
      and (${join(
        targets.map(([n]) => sql`${ident(n)} is not null`),
        ' or ',
      )})`);
  return r.rowCount;
}
