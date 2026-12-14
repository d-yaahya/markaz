/** One small client interface over any PostgreSQL driver. */
import type { Sql } from './sql.ts';

export interface QueryResult<T> {
  rows: T[];
  rowCount: number;
}

export interface SqlClient {
  query: <T = Record<string, unknown>>(query: Sql | string, params?: unknown[]) => Promise<QueryResult<T>>;
  /** Runs a script of several statements with no parameters (migrations). */
  execute: (script: string) => Promise<void>;
  /** Runs `fn` in a transaction; nested calls use savepoints. */
  transaction: <T>(fn: (tx: SqlClient) => Promise<T>) => Promise<T>;
}

type RawExec = (script: string) => Promise<unknown>;
type RawQuery = (
  text: string,
  params: unknown[],
) => Promise<{ rows: unknown[]; rowCount?: number | null; affectedRows?: number }>;

function toText(query: Sql | string, params: unknown[] = []): { text: string; values: unknown[] } {
  return typeof query === 'string' ? { text: query, values: params } : query.toQuery();
}

function makeClient(
  run: RawQuery,
  exec: RawExec,
  begin: <T>(fn: (tx: SqlClient) => Promise<T>) => Promise<T>,
): SqlClient {
  return {
    query: async (query, params) => {
      const { text, values } = toText(query, params);
      const r = await run(text, values);
      return { rows: r.rows as never[], rowCount: r.rowCount ?? r.affectedRows ?? r.rows.length };
    },
    execute: async (script) => {
      await exec(script);
    },
    transaction: begin,
  };
}

function savepointClient(run: RawQuery, exec: RawExec, depth: number): SqlClient {
  return makeClient(run, exec, async (fn) => {
    const name = `sp_${String(depth)}`;
    await run(`savepoint ${name}`, []);
    try {
      const out = await fn(savepointClient(run, exec, depth + 1));
      await run(`release savepoint ${name}`, []);
      return out;
    } catch (e) {
      await run(`rollback to savepoint ${name}`, []);
      throw e;
    }
  });
}

/** Minimal shape of PGlite (`@electric-sql/pglite`), used in tests and local development. */
export interface PgliteLike {
  query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[]; affectedRows?: number }>;
  exec: (script: string) => Promise<unknown>;
  transaction: <T>(
    fn: (tx: { query: PgliteLike['query']; exec: PgliteLike['exec'] }) => Promise<T>,
  ) => Promise<T>;
}

export function fromPglite(db: PgliteLike): SqlClient {
  return makeClient(
    (t, p) => db.query(t, p),
    (script) => db.exec(script),
    (fn) =>
      db.transaction((tx) =>
        fn(
          savepointClient(
            (t, p) => tx.query(t, p),
            (script) => tx.exec(script),
            1,
          ),
        ),
      ),
  );
}

/** Minimal shape of a node-postgres `Pool`. */
export interface PgPoolLike {
  query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }>;
  connect: () => Promise<{
    query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number | null }>;
    release: () => void;
  }>;
}

export function fromPgPool(pool: PgPoolLike): SqlClient {
  return makeClient(
    (t, p) => pool.query(t, p),
    // Without parameters node-postgres uses the simple protocol, which allows several statements.
    (script) => pool.query(script),
    async (fn) => {
      const conn = await pool.connect();
      const run: RawQuery = (t, p) => conn.query(t, p);
      const exec: RawExec = (script) => conn.query(script);
      try {
        await run('begin', []);
        const out = await fn(savepointClient(run, exec, 1));
        await run('commit', []);
        return out;
      } catch (e) {
        await run('rollback', []);
        throw e;
      } finally {
        conn.release();
      }
    },
  );
}
