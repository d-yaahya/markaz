/**
 * Tamper-evident audit log. Each entry stores the hash of the previous one, so
 * editing or deleting any entry breaks the chain and `verifyAuditChain` finds it.
 * The database also forbids UPDATE and DELETE on the table (see `./server`).
 */
import { canonicalJson, sha256 } from './crypto.ts';
import { defaultSensitiveKeys, redact } from './masking.ts';

export interface AuditInput {
  tenantId: string;
  actorId: string | null;
  /** `resource.action`, e.g. `request.approve`. */
  action: string;
  target: { type: string; id: string };
  before?: Record<string, unknown> | null | undefined;
  after?: Record<string, unknown> | null | undefined;
  reason?: string | undefined;
  requestId?: string | undefined;
  ip?: string | undefined;
}

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface AuditEntry {
  id: string;
  at: string;
  tenantId: string;
  actorId: string | null;
  action: string;
  target: { type: string; id: string };
  changes: FieldChange[];
  reason: string | null;
  requestId: string | null;
  ip: string | null;
  prevHash: string;
  hash: string;
}

export const GENESIS = '0'.repeat(64);

const IGNORED = new Set(['updated_at', 'version', 'updated_by']);

export function diff(
  before: Record<string, unknown> | null = null,
  after: Record<string, unknown> | null = null,
): FieldChange[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  const out: FieldChange[] = [];
  for (const field of [...keys].sort()) {
    if (IGNORED.has(field)) continue;
    const from = before?.[field] ?? null;
    const to = after?.[field] ?? null;
    if (canonicalJson(from) !== canonicalJson(to)) out.push({ field, from, to });
  }
  return out;
}

function hashBody(e: Omit<AuditEntry, 'hash'>): string {
  return canonicalJson({ ...e });
}

export async function createAuditEntry(
  input: AuditInput,
  prevHash: string = GENESIS,
  options: { id?: string; at?: Date; sensitiveKeys?: readonly string[] } = {},
): Promise<AuditEntry> {
  const sensitive = new Set(
    [...defaultSensitiveKeys, ...(options.sensitiveKeys ?? [])].map((k) => k.toLowerCase()),
  );
  const changes = diff(input.before ?? null, input.after ?? null).map((c) =>
    sensitive.has(c.field.toLowerCase())
      ? { ...c, from: '[redacted]', to: '[redacted]' }
      : { ...c, from: redact(c.from), to: redact(c.to) },
  );
  const body: Omit<AuditEntry, 'hash'> = {
    id: options.id ?? crypto.randomUUID(),
    at: (options.at ?? new Date()).toISOString(),
    tenantId: input.tenantId,
    actorId: input.actorId,
    action: input.action,
    target: input.target,
    changes,
    reason: input.reason ?? null,
    requestId: input.requestId ?? null,
    ip: input.ip ?? null,
    prevHash,
  };
  return { ...body, hash: await sha256(hashBody(body)) };
}

export interface ChainCheck {
  valid: boolean;
  /** Index of the first entry that doesn't verify. */
  brokenAt: number | null;
}

export async function verifyAuditChain(
  entries: readonly AuditEntry[],
  start: string = GENESIS,
): Promise<ChainCheck> {
  let prev = start;
  for (const [i, e] of entries.entries()) {
    const { hash, ...body } = e;
    if (e.prevHash !== prev || (await sha256(hashBody(body))) !== hash) return { valid: false, brokenAt: i };
    prev = hash;
  }
  return { valid: true, brokenAt: null };
}
