/**
 * Table definitions: one place that produces the DDL, the data dictionary and
 * the column whitelist the repository uses. Every table gets the standard
 * columns (id, tenant, audit stamps, soft delete, optimistic version).
 */
import { ident, raw, sql, type Sql } from './sql.ts';

export type ColumnType =
  | 'text'
  | 'integer'
  | 'bigint'
  | 'numeric'
  | 'boolean'
  | 'date'
  | 'timestamptz'
  | 'uuid'
  | 'jsonb'
  | 'text[]';

/** Data classification drives masking, export and retention (PDPL-aware). */
export type Classification = 'public' | 'internal' | 'personal' | 'sensitive';

export interface ColumnDef {
  type: ColumnType;
  label: { ar: string; en: string };
  description?: string | undefined;
  required?: boolean | undefined;
  unique?: boolean | undefined;
  default?: string | undefined;
  /** `table(column)`, e.g. `organizations(id)`. */
  references?: string | undefined;
  check?: string | undefined;
  classification?: Classification | undefined;
  /** Included in the full-text search vector. */
  searchable?: boolean | undefined;
}

export interface TableDef<C extends Record<string, ColumnDef> = Record<string, ColumnDef>> {
  name: string;
  label: { ar: string; en: string };
  description?: string | undefined;
  columns: C;
  /** Tenant-scoped tables get a tenant_id column and a row-level security policy. Default true. */
  tenant?: boolean | undefined;
  indexes?: (readonly string[])[] | undefined;
}

export const standardColumns = {
  id: { type: 'uuid', label: { ar: 'المعرّف', en: 'ID' }, required: true, default: 'gen_random_uuid()' },
  created_at: {
    type: 'timestamptz',
    label: { ar: 'تاريخ الإنشاء', en: 'Created at' },
    required: true,
    default: 'now()',
  },
  updated_at: {
    type: 'timestamptz',
    label: { ar: 'تاريخ التحديث', en: 'Updated at' },
    required: true,
    default: 'now()',
  },
  created_by: { type: 'uuid', label: { ar: 'أنشأه', en: 'Created by' }, classification: 'internal' },
  updated_by: { type: 'uuid', label: { ar: 'حدّثه', en: 'Updated by' }, classification: 'internal' },
  deleted_at: { type: 'timestamptz', label: { ar: 'تاريخ الحذف', en: 'Deleted at' } },
  version: { type: 'integer', label: { ar: 'الإصدار', en: 'Version' }, required: true, default: '1' },
} satisfies Record<string, ColumnDef>;

const tenantColumn: ColumnDef = {
  type: 'uuid',
  label: { ar: 'الجهة', en: 'Organization' },
  required: true,
  default: 'markaz_current_tenant()',
};

export function defineTable<const C extends Record<string, ColumnDef>>(def: TableDef<C>): TableDef<C> {
  for (const name of [def.name, ...Object.keys(def.columns)]) ident(name);
  for (const name of Object.keys(def.columns))
    if (name in standardColumns || name === 'tenant_id') throw new Error(`"${name}" is a standard column`);
  return def;
}

export function allColumns(def: TableDef): Record<string, ColumnDef> {
  return {
    id: standardColumns.id,
    ...(def.tenant === false ? {} : { tenant_id: tenantColumn }),
    ...def.columns,
    ...Object.fromEntries(Object.entries(standardColumns).filter(([k]) => k !== 'id')),
  };
}

function columnSql(name: string, c: ColumnDef): string {
  const parts = [`"${name}" ${c.type}`];
  if (name === 'id') parts.push('primary key');
  if (c.required) parts.push('not null');
  if (c.unique) parts.push('unique');
  if (c.default) parts.push(`default ${c.default}`);
  if (c.references) parts.push(`references ${c.references}`);
  if (c.check) parts.push(`check (${c.check})`);
  return parts.join(' ');
}

/** Statements that create the table, its indexes, triggers and tenant policy. Run after the base migration. */
export function toDDL(def: TableDef): string {
  const cols = allColumns(def);
  const t = `"${def.name}"`;
  const stmts = [
    `create table ${t} (\n  ${Object.entries(cols)
      .map(([n, c]) => columnSql(n, c))
      .join(',\n  ')}\n)`,
    `create trigger ${def.name}_touch before update on ${t} for each row execute function markaz_touch()`,
    `comment on table ${t} is ${quote(def.label.en)}`,
    ...(def.indexes ?? []).map((cols) => `create index on ${t} (${cols.map((c) => `"${c}"`).join(', ')})`),
  ];
  if (def.tenant !== false) {
    stmts.push(
      `create index on ${t} ("tenant_id")`,
      `alter table ${t} enable row level security`,
      `alter table ${t} force row level security`,
      `create policy tenant_isolation on ${t} using ("tenant_id" = markaz_current_tenant()) with check ("tenant_id" = markaz_current_tenant())`,
    );
  }
  const searchable = Object.entries(def.columns)
    .filter(([, c]) => c.searchable)
    .map(([n]) => n);
  if (searchable.length > 0)
    stmts.push(
      `create index on ${t} using gin (to_tsvector('simple', ${searchable.map((c) => `coalesce("${c}", '')`).join(" || ' ' || ")}))`,
    );
  return stmts.map((s) => s + ';').join('\n');
}

function quote(s: string): string {
  return `'${s.replace(/'/g, "''")}'`;
}

/** Markdown data dictionary: every table, column, type and classification, in Arabic and English. */
export function toDictionary(tables: readonly TableDef[]): string {
  return tables
    .map((def) =>
      [
        `## ${def.label.en} | ${def.label.ar} (\`${def.name}\`)`,
        '',
        ...(def.description ? [def.description, ''] : []),
        '| Column | العمود | Type | Required | Classification |',
        '| --- | --- | --- | --- | --- |',
        ...Object.entries(allColumns(def)).map(
          ([n, c]) =>
            `| \`${n}\` ${c.label.en} | ${c.label.ar} | ${c.type} | ${c.required ? 'yes' : ''} | ${c.classification ?? 'internal'} |`,
        ),
        '',
      ].join('\n'),
    )
    .join('\n');
}

export function columnsOf(def: TableDef): Sql {
  return raw(
    Object.keys(allColumns(def))
      .map((c) => `"${c}"`)
      .join(', '),
  );
}

export const tableIdent = (def: TableDef): Sql => sql`${ident(def.name)}`;
