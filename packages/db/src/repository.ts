/** Tenant-scoped CRUD with whitelisted columns, pagination, search, soft delete and optimistic locking. */
import { AppError, pageMeta, type PageMeta } from '@markaz/core';
import type { SqlClient } from './client.ts';
import { empty, ident, join, raw, sql, type Sql } from './sql.ts';
import { allColumns, columnsOf, type TableDef } from './table.ts';

export interface ListOptions {
  where?: Record<string, unknown> | undefined;
  search?: string | undefined;
  /** Column name, `-` prefix for descending. Default `-created_at`. */
  sort?: string | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
  includeDeleted?: boolean | undefined;
}

export interface Repository<Row> {
  list: (options?: ListOptions) => Promise<{ items: Row[]; page: PageMeta }>;
  find: (id: string, options?: { includeDeleted?: boolean }) => Promise<Row | null>;
  get: (id: string, options?: { includeDeleted?: boolean }) => Promise<Row>;
  insert: (values: Partial<Row>) => Promise<Row>;
  insertMany: (values: Partial<Row>[]) => Promise<Row[]>;
  /** Pass the version you read to reject lost updates with a `conflict` error. */
  update: (id: string, values: Partial<Row>, expectedVersion?: number) => Promise<Row>;
  softDelete: (id: string) => Promise<Row>;
  restore: (id: string) => Promise<Row>;
  /** Permanent delete. For retention jobs and tests, not for user actions. */
  purge: (id: string) => Promise<void>;
  count: (options?: Pick<ListOptions, 'where' | 'search' | 'includeDeleted'>) => Promise<number>;
  with: (client: SqlClient) => Repository<Row>;
}

const PROTECTED = new Set(['id', 'tenant_id', 'created_at', 'updated_at', 'deleted_at', 'version']);

export function createRepository<Row extends object>(def: TableDef, client: SqlClient): Repository<Row> {
  const cols = allColumns(def);
  const t = ident(def.name);
  const selectCols = columnsOf(def);
  const searchable = Object.entries(def.columns)
    .filter(([, c]) => c.searchable)
    .map(([n]) => n);

  const assertColumn = (name: string): void => {
    if (!(name in cols))
      throw new AppError('validation', { message: 'errors.unknownColumn', details: { column: name } });
  };

  const writable = (values: Partial<Row>): [string, unknown][] =>
    Object.entries(values).filter(([k, v]) => {
      assertColumn(k);
      return !PROTECTED.has(k) && v !== undefined;
    });

  const filters = (o: Pick<ListOptions, 'where' | 'search' | 'includeDeleted'> = {}): Sql => {
    const parts: Sql[] = [];
    if (!o.includeDeleted) parts.push(sql`deleted_at is null`);
    if (def.tenant !== false) parts.push(sql`tenant_id = markaz_current_tenant()`);
    for (const [k, v] of Object.entries(o.where ?? {})) {
      assertColumn(k);
      parts.push(
        v === null
          ? sql`${ident(k)} is null`
          : Array.isArray(v)
            ? sql`${ident(k)} = any(${v})`
            : sql`${ident(k)} = ${v}`,
      );
    }
    if (o.search?.trim() && searchable.length > 0) {
      const vector = raw(searchable.map((c) => `coalesce("${c}", '')`).join(" || ' ' || "));
      parts.push(sql`to_tsvector('simple', ${vector}) @@ websearch_to_tsquery('simple', ${o.search.trim()})`);
    }
    return parts.length ? sql`where ${join(parts, ' and ')}` : empty;
  };

  const make = (db: SqlClient): Repository<Row> => {
    const find: Repository<Row>['find'] = async (id, o = {}) => {
      const r = await db.query<Row>(
        sql`select ${selectCols} from ${t} ${filters({ where: { id }, includeDeleted: o.includeDeleted })}`,
      );
      return r.rows[0] ?? null;
    };
    const get: Repository<Row>['get'] = async (id, o) => {
      const row = await find(id, o);
      if (!row) throw new AppError('notFound');
      return row;
    };
    const setOne = async (
      id: string,
      assignments: Sql,
      expectedVersion?: number,
      includeDeleted = false,
    ): Promise<Row> => {
      const versionCheck = expectedVersion === undefined ? empty : sql` and version = ${expectedVersion}`;
      const r = await db.query<Row>(
        sql`update ${t} set ${assignments} ${filters({ where: { id }, includeDeleted })}${versionCheck} returning ${selectCols}`,
      );
      if (r.rows[0]) return r.rows[0];
      await get(id, { includeDeleted: true });
      throw new AppError('conflict');
    };

    return {
      find,
      get,
      list: async (o = {}) => {
        const sort = o.sort ?? '-created_at';
        const column = sort.replace(/^-/, '');
        assertColumn(column);
        const page = Math.max(1, o.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, o.pageSize ?? 20));
        const where = filters(o);
        const [rows, total] = await Promise.all([
          db.query<Row>(
            sql`select ${selectCols} from ${t} ${where} order by ${ident(column)} ${raw(sort.startsWith('-') ? 'desc' : 'asc')}, id limit ${pageSize} offset ${(page - 1) * pageSize}`,
          ),
          db.query<{ n: number }>(sql`select count(*)::int as n from ${t} ${where}`),
        ]);
        return { items: rows.rows, page: pageMeta(page, pageSize, total.rows[0]?.n ?? 0) };
      },
      insert: async (values) => {
        const entries = writable(values);
        const r = await db.query<Row>(
          entries.length
            ? sql`insert into ${t} (${join(entries.map(([k]) => ident(k)))}) values (${join(entries.map(([, v]) => sql`${v}`))}) returning ${selectCols}`
            : sql`insert into ${t} default values returning ${selectCols}`,
        );
        const row = r.rows[0];
        if (!row) throw new AppError('internal');
        return row;
      },
      insertMany: async (list) => {
        const out: Row[] = [];
        await db.transaction(async (tx) => {
          const repo = make(tx);
          for (const v of list) out.push(await repo.insert(v));
        });
        return out;
      },
      update: async (id, values, expectedVersion) => {
        const entries = writable(values);
        if (entries.length === 0) return get(id);
        return setOne(id, join(entries.map(([k, v]) => sql`${ident(k)} = ${v}`)), expectedVersion);
      },
      softDelete: (id) => setOne(id, sql`deleted_at = now()`),
      restore: (id) => setOne(id, sql`deleted_at = null`, undefined, true),
      purge: async (id) => {
        await db.query(sql`delete from ${t} ${filters({ where: { id }, includeDeleted: true })}`);
      },
      count: async (o) => {
        const r = await db.query<{ n: number }>(sql`select count(*)::int as n from ${t} ${filters(o)}`);
        return r.rows[0]?.n ?? 0;
      },
      with: (c) => make(c),
    };
  };
  return make(client);
}
