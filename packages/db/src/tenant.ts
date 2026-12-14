/** Tenant and actor context for row-level security. Every tenant query runs inside one. */
import type { SqlClient } from './client.ts';
import { ident, sql } from './sql.ts';

export interface ScopeOptions {
  actorId?: string | undefined;
  /** A non-owner database role, so row-level security applies even to the table owner. */
  role?: string | undefined;
}

export function withTenant<T>(
  client: SqlClient,
  tenantId: string,
  fn: (tx: SqlClient) => Promise<T>,
  options: ScopeOptions = {},
): Promise<T> {
  return client.transaction(async (tx) => {
    await tx.query(sql`select set_config('markaz.tenant_id', ${tenantId}, true)`);
    if (options.actorId) await tx.query(sql`select set_config('markaz.actor_id', ${options.actorId}, true)`);
    if (options.role) await tx.query(sql`set local role ${ident(options.role)}`);
    return fn(tx);
  });
}
