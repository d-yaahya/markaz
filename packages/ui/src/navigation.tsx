/** Tabs, breadcrumbs and pagination. Arrow keys follow the reading direction. */
import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx, useDirection } from './hooks.ts';
import { Icon } from './icons.tsx';
import { useMarkaz, useT } from './provider.tsx';

export interface TabItem {
  id: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean | undefined;
}

export function Tabs({
  items,
  value,
  onChange,
  label,
}: {
  items: readonly TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}) {
  const base = useId();
  const dir = useDirection();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = items.filter((i) => !i.disabled);

  const onKey = (e: KeyboardEvent) => {
    const i = enabled.findIndex((t) => t.id === value);
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    let target: TabItem | undefined;
    if (e.key === forward) target = enabled[(i + 1) % enabled.length];
    else if (e.key === back) target = enabled[(i - 1 + enabled.length) % enabled.length];
    else if (e.key === 'Home') target = enabled[0];
    else if (e.key === 'End') target = enabled[enabled.length - 1];
    if (!target) return;
    e.preventDefault();
    onChange(target.id);
    refs.current[items.indexOf(target)]?.focus();
  };

  return (
    <div className="mk-tabs">
      <div role="tablist" aria-label={label} className="mk-tabs__list" onKeyDown={onKey}>
        {items.map((item, i) => (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${item.id}`}
            aria-controls={`${base}-panel-${item.id}`}
            aria-selected={item.id === value}
            tabIndex={item.id === value ? 0 : -1}
            disabled={item.disabled}
            className="mk-tabs__tab"
            onClick={() => {
              onChange(item.id);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${base}-panel-${item.id}`}
          aria-labelledby={`${base}-tab-${item.id}`}
          hidden={item.id !== value}
          tabIndex={0}
          className="mk-tabs__panel"
        >
          {item.id === value && item.content}
        </div>
      ))}
    </div>
  );
}

export interface Crumb {
  label: ReactNode;
  href?: string | undefined;
}

export function Breadcrumb({ items }: { items: readonly Crumb[] }) {
  const t = useT();
  return (
    <nav aria-label={t('ui.breadcrumb')} className="mk-breadcrumb">
      <ol>
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i}>
              {c.href && !last ? (
                <a href={c.href}>{c.label}</a>
              ) : (
                <span aria-current={last ? 'page' : undefined}>{c.label}</span>
              )}
              {!last && <Icon name="chevronForward" size="sm" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Page numbers with ellipses; at most 7 controls so it fits on a phone. */
export function pageWindow(page: number, count: number): (number | 'gap')[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const pages = new Set([1, count, page - 1, page, page + 1].filter((p) => p >= 1 && p <= count));
  if (page <= 3) [2, 3, 4].forEach((p) => pages.add(p));
  if (page >= count - 2) [count - 3, count - 2, count - 1].forEach((p) => pages.add(p));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && p - prev > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

export function Pagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  const t = useT();
  const { format } = useMarkaz();
  if (pageCount <= 1) return null;
  return (
    <nav aria-label={t('ui.pagination')} className="mk-pagination">
      <button
        type="button"
        className="mk-icon-btn mk-btn--ghost"
        disabled={page <= 1}
        aria-label={t('ui.previous')}
        onClick={() => {
          onChange(page - 1);
        }}
      >
        <Icon name="chevronBack" />
      </button>
      {pageWindow(page, pageCount).map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${String(i)}`} className="mk-pagination__gap" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            className={cx('mk-pagination__page', p === page && 'is-current')}
            aria-current={p === page ? 'page' : undefined}
            aria-label={t('ui.page', { page: p, count: pageCount })}
            onClick={() => {
              onChange(p);
            }}
          >
            {format.number(p)}
          </button>
        ),
      )}
      <button
        type="button"
        className="mk-icon-btn mk-btn--ghost"
        disabled={page >= pageCount}
        aria-label={t('ui.next')}
        onClick={() => {
          onChange(page + 1);
        }}
      >
        <Icon name="chevronForward" />
      </button>
    </nav>
  );
}
