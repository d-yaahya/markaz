/** Database schema for organizations, users, memberships and the append-only audit log. */
import { sql, type Migration, type SqlClient } from '@markaz/db';
import {
  createAuditEntry,
  GENESIS,
  verifyAuditChain,
  type AuditEntry,
  type AuditInput,
  type ChainCheck,
} from '../audit.ts';

export const authMigration: Migration = {
  id: '0100_markaz_auth',
  sql: `
create table organizations (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references organizations(id),
  kind text not null,
  name_ar text not null,
  name_en text,
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on organizations (parent_id);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  phone text unique,
  national_id_hash text unique,
  name_ar text,
  name_en text,
  password_hash text,
  totp_secret text,
  preferences jsonb not null default '{}',
  status text not null default 'active' check (status in ('active', 'suspended', 'invited')),
  created_at timestamptz not null default now(),
  last_login_at timestamptz,
  deleted_at timestamptz
);
comment on column users.national_id_hash is 'Hash of the national ID; the ID itself is never stored in clear text.';

create table memberships (
  user_id uuid not null references users(id),
  org_id uuid not null references organizations(id),
  roles text[] not null,
  scope text not null default 'org' check (scope in ('org', 'subtree')),
  created_at timestamptz not null default now(),
  primary key (user_id, org_id)
);

create or replace function markaz_org_ancestors(org uuid) returns setof uuid
  language sql stable as $$
  with recursive a(id) as (
    select parent_id from organizations where id = org
    union all
    select o.parent_id from organizations o join a on o.id = a.id
  )
  select id from a where id is not null
$$;

create table audit_entries (
  seq bigint generated always as identity primary key,
  id uuid not null unique,
  at timestamptz not null,
  tenant_id uuid not null,
  actor_id uuid,
  action text not null,
  target_type text not null,
  target_id text not null,
  changes jsonb not null,
  reason text,
  request_id text,
  ip text,
  prev_hash text not null,
  hash text not null unique
);
create index on audit_entries (tenant_id, seq);
create index on audit_entries (target_type, target_id);

create or replace function markaz_audit_append_only() returns trigger
  language plpgsql as $$
begin
  raise exception 'audit_entries is append-only';
end $$;
create trigger audit_entries_no_update before update or delete on audit_entries
  for each row execute function markaz_audit_append_only();
create trigger audit_entries_no_truncate before truncate on audit_entries
  for each statement execute function markaz_audit_append_only();
`,
};

interface AuditRow {
  id: string;
  at: Date;
  tenant_id: string;
  actor_id: string | null;
  action: string;
  target_type: string;
  target_id: string;
  changes: AuditEntry['changes'];
  reason: string | null;
  request_id: string | null;
  ip: string | null;
  prev_hash: string;
  hash: string;
}

const fromRow = (r: AuditRow): AuditEntry => ({
  id: r.id,
  at: new Date(r.at).toISOString(),
  tenantId: r.tenant_id,
  actorId: r.actor_id,
  action: r.action,
  target: { type: r.target_type, id: r.target_id },
  changes: r.changes,
  reason: r.reason,
  requestId: r.request_id,
  ip: r.ip,
  prevHash: r.prev_hash,
  hash: r.hash,
});

/** Appends to the tenant's chain. Call inside the same transaction as the change it records. */
export async function appendAudit(
  client: SqlClient,
  input: AuditInput,
  options?: { sensitiveKeys?: readonly string[] },
): Promise<AuditEntry> {
  return client.transaction(async (tx) => {
    await tx.query(sql`select pg_advisory_xact_lock(hashtext(${`audit:${input.tenantId}`}))`);
    const last = await tx.query<{ hash: string }>(
      sql`select hash from audit_entries where tenant_id = ${input.tenantId} order by seq desc limit 1`,
    );
    const entry = await createAuditEntry(input, last.rows[0]?.hash ?? GENESIS, options);
    await tx.query(sql`insert into audit_entries (id, at, tenant_id, actor_id, action, target_type, target_id, changes, reason, request_id, ip, prev_hash, hash)
      values (${entry.id}, ${entry.at}, ${entry.tenantId}, ${entry.actorId}, ${entry.action}, ${entry.target.type}, ${entry.target.id},
              ${JSON.stringify(entry.changes)}::jsonb, ${entry.reason}, ${entry.requestId}, ${entry.ip}, ${entry.prevHash}, ${entry.hash})`);
    return entry;
  });
}

export async function readAudit(client: SqlClient, tenantId: string): Promise<AuditEntry[]> {
  const r = await client.query<AuditRow>(
    sql`select * from audit_entries where tenant_id = ${tenantId} order by seq`,
  );
  return r.rows.map(fromRow);
}

export async function verifyTenantAudit(client: SqlClient, tenantId: string): Promise<ChainCheck> {
  return verifyAuditChain(await readAudit(client, tenantId));
}
