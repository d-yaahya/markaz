import { PGlite } from '@electric-sql/pglite';
import { AppError } from '@markaz/core';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  anonymizeOlderThan,
  archiveOlderThan,
  baseMigration,
  createRepository,
  defineTable,
  fromPglite,
  ident,
  migrate,
  parseCsv,
  parseCsvObjects,
  referenceNumber,
  shortCode,
  sql,
  toCsv,
  toDDL,
  toDictionary,
  uuidv7,
  uuidv7Time,
  withTenant,
  type SqlClient,
} from './index.ts';

const requests = defineTable({
  name: 'requests',
  label: { ar: 'الطلبات', en: 'Requests' },
  columns: {
    title: { type: 'text', label: { ar: 'العنوان', en: 'Title' }, required: true, searchable: true },
    status: { type: 'text', label: { ar: 'الحالة', en: 'Status' }, required: true, default: "'open'" },
    requester_phone: {
      type: 'text',
      label: { ar: 'جوال مقدم الطلب', en: 'Requester phone' },
      classification: 'personal',
    },
  },
  indexes: [['status']],
});

interface RequestRow {
  id: string;
  tenant_id: string;
  title: string;
  status: string;
  requester_phone: string | null;
  version: number;
  deleted_at: Date | null;
}

const T1 = '00000000-0000-4000-8000-000000000001';
const T2 = '00000000-0000-4000-8000-000000000002';
let db: SqlClient;

beforeAll(async () => {
  db = fromPglite(await PGlite.create());
  const result = await migrate(db, [
    baseMigration,
    { id: '0001_requests', sql: toDDL(requests) },
    {
      id: '0002_app_role',
      sql: 'create role app_user; grant select, insert, update, delete on requests to app_user;',
    },
  ]);
  expect(result.applied).toEqual(['0000_markaz_base', '0001_requests', '0002_app_role']);
});

describe('sql builder', () => {
  it('binds values and quotes identifiers', () => {
    const q =
      sql`select * from ${ident('requests')} where title = ${"x'; drop table requests;--"} and n > ${3}`.toQuery();
    expect(q.text).toBe('select * from "requests" where title = $1 and n > $2');
    expect(q.values).toEqual(["x'; drop table requests;--", 3]);
    expect(() => ident('requests; drop')).toThrow(/Unsafe/);
  });
});

describe('migrations', () => {
  it('skips applied migrations and refuses edited ones', async () => {
    const again = await migrate(db, [baseMigration, { id: '0001_requests', sql: toDDL(requests) }]);
    expect(again.applied).toEqual([]);
    await expect(migrate(db, [{ id: '0001_requests', sql: 'select 1' }])).rejects.toThrow(/changed after/);
  });
});

describe('tenant-scoped repository', () => {
  const repo = (tx: SqlClient) => createRepository<RequestRow>(requests, tx);

  it('isolates tenants, even for raw queries under row-level security', async () => {
    await withTenant(db, T1, (tx) =>
      repo(tx).insertMany([{ title: 'إنارة الشارع' }, { title: 'صيانة رصيف' }]),
    );
    await withTenant(db, T2, (tx) => repo(tx).insert({ title: 'طلب جهة أخرى' }));
    const t1 = await withTenant(db, T1, (tx) => repo(tx).list());
    expect(t1.items.map((r) => r.title).sort()).toEqual(['إنارة الشارع', 'صيانة رصيف']);
    expect(t1.page).toEqual({ page: 1, pageSize: 20, total: 2, pageCount: 1 });
    const raw = await withTenant(db, T1, (tx) => tx.query('select title from requests'), {
      role: 'app_user',
    });
    expect(raw.rows).toHaveLength(2);
    await expect(
      withTenant(db, T1, (tx) => tx.query(sql`insert into requests (tenant_id, title) values (${T2}, 'x')`), {
        role: 'app_user',
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('updates with optimistic locking and bumps the version', async () => {
    await withTenant(db, T1, async (tx) => {
      const r = repo(tx);
      const created = await r.insert({ title: 'نسخة', requester_phone: '+966500000000' });
      expect(created.version).toBe(1);
      const updated = await r.update(created.id, { status: 'closed' }, 1);
      expect([updated.status, updated.version]).toEqual(['closed', 2]);
      await expect(r.update(created.id, { status: 'open' }, 1)).rejects.toMatchObject({ code: 'conflict' });
      await expect(r.get(uuidv7())).rejects.toMatchObject({ code: 'notFound' });
    });
  });

  it('soft deletes, restores, filters, searches and sorts', async () => {
    await withTenant(db, T1, async (tx) => {
      const r = repo(tx);
      const item = await r.insert({ title: 'حفرة في الطريق' });
      await r.softDelete(item.id);
      expect(await r.find(item.id)).toBeNull();
      expect((await r.find(item.id, { includeDeleted: true }))?.deleted_at).toBeInstanceOf(Date);
      await r.restore(item.id);
      expect(await r.count({ search: 'حفرة' })).toBe(1);
      expect((await r.list({ where: { status: 'closed' } })).items).toHaveLength(1);
      const sorted = await r.list({ sort: 'title' });
      expect(sorted.items[0]?.title).toBe('إنارة الشارع');
      await expect(r.list({ sort: 'password' })).rejects.toBeInstanceOf(AppError);
      await expect(r.insert({ title: 'x', is_admin: true } as Partial<RequestRow>)).rejects.toMatchObject({
        code: 'validation',
      });
    });
  });

  it('rolls back the whole transaction on error', async () => {
    const before = await withTenant(db, T1, (tx) => repo(tx).count());
    await expect(
      withTenant(db, T1, async (tx) => {
        await repo(tx).insert({ title: 'سيُلغى' });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(await withTenant(db, T1, (tx) => repo(tx).count())).toBe(before);
  });
});

describe('lifecycle', () => {
  it('anonymizes personal data and archives old rows', async () => {
    await db.query(`update requests set created_at = now() - interval '400 days' where title = 'نسخة'`);
    expect(await anonymizeOlderThan(db, requests, 365)).toBe(1);
    const row = await db.query<{ requester_phone: string | null }>(
      `select requester_phone from requests where title = 'نسخة'`,
    );
    expect(row.rows[0]?.requester_phone).toBeNull();
    expect(await archiveOlderThan(db, requests, 365)).toBe(1);
    expect((await db.query(`select 1 from requests_archive where title = 'نسخة'`)).rows).toHaveLength(1);
  });
});

describe('ids, dictionary and CSV', () => {
  it('generates time-ordered UUIDv7 and readable references', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(uuidv7Time(a).getTime()).toBe(1_700_000_000_000);
    expect(referenceNumber('REQ', 2026, 123)).toBe('REQ-2026-000123');
    expect(shortCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
  });

  it('documents tables in both languages', () => {
    const md = toDictionary([requests]);
    expect(md).toContain('| `requester_phone` Requester phone | جوال مقدم الطلب | text |  | personal |');
    expect(md).toContain('`tenant_id`');
  });

  it('round-trips CSV with Arabic, quotes and formula protection', () => {
    const rows = [{ name: 'سارة، أحمد', note: 'قال "مرحباً"\nسطر', cmd: '=HYPERLINK("x")' }];
    const csv = toCsv(rows, [
      { key: 'name', header: 'الاسم' },
      { key: 'note', header: 'ملاحظة' },
      { key: 'cmd', header: 'أمر' },
    ]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(parseCsvObjects(csv)).toEqual([
      { الاسم: 'سارة، أحمد', ملاحظة: 'قال "مرحباً"\nسطر', أمر: `'=HYPERLINK("x")` },
    ]);
    expect(parseCsv('a;b\r\n1;2', ';')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});
