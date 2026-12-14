/** Cards, stats, tables, search, filters, simple charts and file previews. */
import { normalizeArabic } from '@markaz/core';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { EmptyState, LiveRegion, type Tone } from './feedback.tsx';
import { cx, useDebouncedValue } from './hooks.ts';
import { Icon, type IconName } from './icons.tsx';
import { Pagination } from './navigation.tsx';
import { useMarkaz, useT } from './provider.tsx';

export function Card({
  title,
  actions,
  children,
  className,
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}) {
  return (
    <section className={cx('mk-card', className)}>
      {(title ?? actions) && (
        <header className="mk-card__head">
          {title && <h2 className="mk-card__title">{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  icon?: IconName | undefined;
  /** Change versus the previous period, already formatted, with its tone. */
  delta?: { text: string; tone: Tone } | undefined;
  hint?: ReactNode | undefined;
}

export function StatCard({ label, value, icon, delta, hint }: StatCardProps) {
  return (
    <div className="mk-card mk-stat">
      <div className="mk-stat__head">
        <span className="mk-stat__label">{label}</span>
        {icon && (
          <span className="mk-stat__icon">
            <Icon name={icon} />
          </span>
        )}
      </div>
      <p className="mk-stat__value">{value}</p>
      {(delta ?? hint) && (
        <p className="mk-stat__foot">
          {delta && <span className={cx('mk-badge', `mk-tone--${delta.tone}`)}>{delta.text}</span>}
          {hint && <span>{hint}</span>}
        </p>
      )}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  placeholder?: string;
}) {
  const t = useT();
  const id = useId();
  return (
    <div className="mk-search" role="search">
      <label htmlFor={id} className="mk-visually-hidden">
        {label ?? t('ui.search')}
      </label>
      <Icon name="search" size="sm" className="mk-search__icon" />
      <input
        id={id}
        type="search"
        className="mk-input mk-search__input"
        value={value}
        placeholder={placeholder ?? t('ui.search')}
        onChange={(e) => {
          onChange(e.target.value);
        }}
      />
    </div>
  );
}

/** Toggle chips for quick filters; each is a pressed/unpressed button. */
export function FilterChips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: string; label: ReactNode }[];
  value: readonly string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <div className="mk-chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            className="mk-chip"
            aria-pressed={on}
            onClick={() => {
              onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value]);
            }}
          >
            {on && <Icon name="check" size="sm" />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export interface Column<R> {
  key: string;
  header: string;
  render?: ((row: R) => ReactNode) | undefined;
  /** Value used for sorting and searching. */
  value?: ((row: R) => string | number | null | undefined) | undefined;
  sortable?: boolean | undefined;
  align?: 'start' | 'end' | undefined;
}

export interface DataTableProps<R> {
  caption: string;
  rows: readonly R[];
  columns: readonly Column<R>[];
  rowKey: (row: R) => string;
  searchable?: boolean | undefined;
  pageSize?: number | undefined;
  empty?: ReactNode | undefined;
}

/** Sort, search (Arabic-aware) and paginate on the client. On narrow screens rows become cards. */
export function DataTable<R>({
  caption,
  rows,
  columns,
  rowKey,
  searchable = false,
  pageSize = 10,
  empty,
}: DataTableProps<R>) {
  const t = useT();
  const { format } = useMarkaz();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(query, 200);

  const valueOf = (c: Column<R>, r: R): string | number | null | undefined =>
    c.value ? c.value(r) : ((r as Record<string, unknown>)[c.key] as string | number | null | undefined);

  const visible = useMemo(() => {
    const needle = normalizeArabic(q);
    let list = needle
      ? rows.filter((r) => columns.some((c) => normalizeArabic(String(valueOf(c, r) ?? '')).includes(needle)))
      : [...rows];
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col)
        list = list.sort((a, b) => {
          const x = valueOf(col, a) ?? '';
          const y = valueOf(col, b) ?? '';
          const cmp =
            typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar');
          return sort.dir === 'asc' ? cmp : -cmp;
        });
    }
    return list;
    // valueOf only reads columns, which is already a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, columns, q, sort]);

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pageCount);
  const shown = visible.slice((current - 1) * pageSize, current * pageSize);

  return (
    <div className="mk-table-wrap">
      {searchable && (
        <div className="mk-table__tools">
          <SearchInput
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
          />
          <LiveRegion>{t('ui.results', { count: visible.length })}</LiveRegion>
        </div>
      )}
      {shown.length === 0 ? (
        (empty ?? <EmptyState />)
      ) : (
        <table className="mk-table">
          <caption className="mk-visually-hidden">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    scope="col"
                    className={cx(c.align === 'end' && 'is-end')}
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.sortable ? (
                      <button
                        type="button"
                        className="mk-table__sort"
                        onClick={() => {
                          setSort(
                            active && sort.dir === 'asc'
                              ? { key: c.key, dir: 'desc' }
                              : { key: c.key, dir: 'asc' },
                          );
                        }}
                      >
                        {c.header}
                        <Icon
                          name={active && sort.dir === 'desc' ? 'chevronDown' : 'chevronUp'}
                          size="sm"
                          className={cx(!active && 'is-idle')}
                        />
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={rowKey(r)}>
                {columns.map((c) => {
                  const v = valueOf(c, r);
                  return (
                    <td key={c.key} data-label={c.header} className={cx(c.align === 'end' && 'is-end')}>
                      {c.render ? c.render(r) : typeof v === 'number' ? format.number(v) : v}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Pagination page={current} pageCount={pageCount} onChange={setPage} />
    </div>
  );
}

/** Horizontal bars with the numbers written out; the data is also readable as a list. */
export function BarChart({
  label,
  data,
  tone = 'info',
}: {
  label: string;
  data: readonly { label: string; value: number }[];
  tone?: Tone;
}) {
  const { format } = useMarkaz();
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <figure className="mk-bars">
      <figcaption className="mk-bars__caption">{label}</figcaption>
      <ul>
        {data.map((d) => (
          <li key={d.label} className="mk-bars__row">
            <span className="mk-bars__label">{d.label}</span>
            <span className={cx('mk-bars__track', `mk-tone--${tone}`)} aria-hidden="true">
              <span className="mk-bars__bar" style={{ inlineSize: `${String((d.value / max) * 100)}%` }} />
            </span>
            <span className="mk-bars__value">{format.number(d.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** A tiny trend line; decorative, so always pair it with the actual numbers. */
export function Sparkline({ values }: { values: readonly number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const span = Math.max(1, Math.max(...values) - min);
  const points = values
    .map((v, i) => `${String((i / (values.length - 1)) * 100)},${String(28 - ((v - min) / span) * 26)}`)
    .join(' ');
  return (
    <svg
      className="mk-spark"
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export function FilePreview({
  name,
  size,
  url,
  type,
}: {
  name: string;
  size: number;
  url?: string | undefined;
  type?: string | undefined;
}) {
  const { format } = useMarkaz();
  const isImage = type?.startsWith('image/') && url;
  return (
    <figure className="mk-file">
      {isImage ? (
        <img src={url} alt={name} className="mk-file__thumb" loading="lazy" />
      ) : (
        <span className="mk-file__icon">
          <Icon name="file" size="lg" />
        </span>
      )}
      <figcaption>
        <span className="mk-file__name">{name}</span>
        <span className="mk-file__meta">{format.fileSize(size)}</span>
      </figcaption>
    </figure>
  );
}
