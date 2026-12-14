/** Page structure: app shell with skip link, header, sidebar, footer and layout primitives. */
import { useEffect, type CSSProperties, type ElementType, type ReactNode } from 'react';
import { cx, useDisclosure, useMediaQuery } from './hooks.ts';
import { Icon, type IconName } from './icons.tsx';
import { useT } from './provider.tsx';

export interface NavItem {
  href: string;
  label: ReactNode;
  icon?: IconName | undefined;
  current?: boolean | undefined;
  badge?: ReactNode | undefined;
}

export function SideNav({ items, label }: { items: readonly NavItem[]; label?: string | undefined }) {
  const t = useT();
  return (
    <nav aria-label={label ?? t('ui.mainNav')} className="mk-sidenav">
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <a href={item.href} aria-current={item.current ? 'page' : undefined} className="mk-sidenav__link">
              {item.icon && <Icon name={item.icon} />}
              <span>{item.label}</span>
              {item.badge && <span className="mk-sidenav__badge">{item.badge}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export interface AppShellProps {
  brand: ReactNode;
  nav?: readonly NavItem[] | undefined;
  headerActions?: ReactNode | undefined;
  footer?: ReactNode | undefined;
  children: ReactNode;
}

/** Skip link, sticky header, sidebar (a drawer below 64rem) and a single `main` landmark. */
export function AppShell({ brand, nav, headerActions, footer, children }: AppShellProps) {
  const t = useT();
  const drawer = useDisclosure();
  const wide = useMediaQuery('(min-width: 64rem)');
  const close = drawer.onClose;

  useEffect(() => {
    if (wide) close();
  }, [wide, close]);

  useEffect(() => {
    if (!drawer.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [drawer.open, close]);

  return (
    <div className={cx('mk-shell', nav && 'has-nav')}>
      <a href="#mk-main" className="mk-skip">
        {t('ui.skipToContent')}
      </a>
      <header className="mk-header">
        {nav && !wide && (
          <button
            type="button"
            className="mk-icon-btn mk-btn--ghost"
            aria-expanded={drawer.open}
            aria-controls="mk-sidebar"
            aria-label={drawer.open ? t('ui.closeMenu') : t('ui.openMenu')}
            onClick={drawer.onToggle}
          >
            <Icon name={drawer.open ? 'close' : 'menu'} />
          </button>
        )}
        <div className="mk-header__brand">{brand}</div>
        {headerActions && <div className="mk-header__actions">{headerActions}</div>}
      </header>
      {nav && (
        <>
          <aside
            id="mk-sidebar"
            className={cx('mk-sidebar', drawer.open && 'is-open')}
            hidden={!wide && !drawer.open}
          >
            <SideNav items={nav} />
          </aside>
          {drawer.open && !wide && <div className="mk-scrim" aria-hidden="true" onClick={close} />}
        </>
      )}
      <main id="mk-main" tabIndex={-1} className="mk-main">
        {children}
      </main>
      {footer && <footer className="mk-footer">{footer}</footer>}
    </div>
  );
}

export function Container({
  children,
  size = 'lg',
}: {
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'full';
}) {
  return <div className={cx('mk-container', `mk-container--${size}`)}>{children}</div>;
}

type Space = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export function Stack({
  children,
  gap = 'md',
  direction = 'column',
  align,
  wrap,
  as: As = 'div',
}: {
  children: ReactNode;
  gap?: Space;
  direction?: 'row' | 'column';
  align?: 'start' | 'center' | 'end' | 'stretch' | undefined;
  wrap?: boolean | undefined;
  as?: ElementType;
}) {
  return (
    <As
      className={cx(
        'mk-stack',
        `mk-gap--${gap}`,
        direction === 'row' && 'mk-stack--row',
        wrap && 'mk-stack--wrap',
      )}
      style={align ? { alignItems: align } : undefined}
    >
      {children}
    </As>
  );
}

/** Responsive auto-fit grid: columns are at least `min` wide, so phones get one column. */
export function Grid({
  children,
  min = '16rem',
  gap = 'md',
}: {
  children: ReactNode;
  min?: string;
  gap?: Space;
}) {
  return (
    <div className={cx('mk-grid', `mk-gap--${gap}`)} style={{ '--mk-grid-min': min } as CSSProperties}>
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumb?: ReactNode;
}) {
  return (
    <div className="mk-page-header">
      {breadcrumb}
      <div className="mk-page-header__row">
        <div>
          <h1 className="mk-page-header__title">{title}</h1>
          {description && <p className="mk-page-header__desc">{description}</p>}
        </div>
        {actions && <div className="mk-page-header__actions">{actions}</div>}
      </div>
    </div>
  );
}

/** Standard dashboard page: header, a row of stats, then the main content. */
export function DashboardTemplate({
  header,
  stats,
  children,
}: {
  header: ReactNode;
  stats?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Container>
      <Stack gap="lg">
        {header}
        {stats && <Grid min="14rem">{stats}</Grid>}
        {children}
      </Stack>
    </Container>
  );
}

/** Standard list/detail page: content with an optional side column that stacks on phones. */
export function DetailTemplate({
  header,
  aside,
  children,
}: {
  header: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Container>
      <Stack gap="lg">
        {header}
        <div className={cx('mk-detail', aside ? 'has-aside' : false)}>
          <div className="mk-detail__main">{children}</div>
          {aside && <aside className="mk-detail__aside">{aside}</aside>}
        </div>
      </Stack>
    </Container>
  );
}

export function Footer({ children }: { children: ReactNode }) {
  return <div className="mk-container mk-container--lg mk-footer__inner">{children}</div>;
}
