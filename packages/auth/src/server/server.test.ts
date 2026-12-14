import { PGlite } from '@electric-sql/pglite';
import { baseMigration, fromPglite, migrate, sql } from '@markaz/db';
import { describe, expect, it } from 'vitest';
import {
  appendAudit,
  authMigration,
  checkPasswordStrength,
  hashPassword,
  readAudit,
  verifyPassword,
  verifyTenantAudit,
} from './index.ts';

describe('passwords', () => {
  it('hashes with scrypt and verifies', async () => {
    const h = await hashPassword('كلمة-مرور-طويلة-2026');
    expect(h.startsWith('scrypt$16384$8$1$')).toBe(true);
    expect(await verifyPassword('كلمة-مرور-طويلة-2026', h)).toBe(true);
    expect(await verifyPassword('wrong', h)).toBe(false);
    expect(checkPasswordStrength('short').problems).toContain('password.tooShort');
    expect(checkPasswordStrength('sara-long-password-1', ['sara']).problems).toEqual([
      'password.containsPersonalInfo',
    ]);
  });
});

describe('audit store', () => {
  it('appends a verified chain and refuses edits', async () => {
    const db = fromPglite(await PGlite.create());
    await migrate(db, [baseMigration, authMigration]);
    const t = '00000000-0000-4000-8000-0000000000aa';
    for (const status of ['open', 'review', 'closed'])
      await appendAudit(db, {
        tenantId: t,
        actorId: null,
        action: 'request.update',
        target: { type: 'request', id: 'r1' },
        after: { status },
      });
    expect(await readAudit(db, t)).toHaveLength(3);
    expect(await verifyTenantAudit(db, t)).toEqual({ valid: true, brokenAt: null });
    await expect(db.query(sql`update audit_entries set action = 'x'`)).rejects.toThrow(/append-only/);
    await expect(db.query(sql`delete from audit_entries`)).rejects.toThrow(/append-only/);
    const orgs = await db.query<{ id: string }>(
      sql`insert into organizations (kind, name_ar) values ('ministry', 'وزارة') returning id`,
    );
    const m = orgs.rows[0]?.id ?? '';
    const child = await db.query<{ id: string }>(
      sql`insert into organizations (kind, name_ar, parent_id) values ('branch', 'فرع', ${m}) returning id`,
    );
    const anc = await db.query<{ a: string }>(
      sql`select markaz_org_ancestors(${child.rows[0]?.id ?? ''}) as a`,
    );
    expect(anc.rows.map((r) => r.a)).toEqual([m]);
  });
});
