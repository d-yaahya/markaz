/** Status and feedback: alerts, toasts, badges, loading, progress, empty and error states. */
import { toAppError } from '@markaz/core';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button } from './actions.tsx';
import { cx } from './hooks.ts';
import { Icon, type IconName } from './icons.tsx';
import { useMarkaz, useT } from './provider.tsx';

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const toneIcon: Record<Tone, IconName> = {
  neutral: 'info',
  info: 'info',
  success: 'success',
  warning: 'alert',
  danger: 'error',
};

export interface AlertProps {
  tone?: Tone | undefined;
  title?: ReactNode | undefined;
  children?: ReactNode;
  action?: ReactNode | undefined;
  onDismiss?: (() => void) | undefined;
}

/** Danger alerts interrupt screen readers; others are announced politely. */
export function Alert({ tone = 'info', title, children, action, onDismiss }: AlertProps) {
  const t = useT();
  return (
    <div className={cx('mk-alert', `mk-tone--${tone}`)} role={tone === 'danger' ? 'alert' : 'status'}>
      <Icon name={toneIcon[tone]} />
      <div className="mk-alert__body">
        {title && <p className="mk-alert__title">{title}</p>}
        {children && <div>{children}</div>}
        {action && <div className="mk-alert__action">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="mk-icon-btn mk-btn--ghost"
          onClick={onDismiss}
          aria-label={t('ui.dismiss')}
        >
          <Icon name="close" size="sm" />
        </button>
      )}
    </div>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone | undefined; children: ReactNode }) {
  return <span className={cx('mk-badge', `mk-tone--${tone}`)}>{children}</span>;
}

/** Renders a state from an @markaz/engines machine (or anything with a label and tone). */
export function StatusBadge({
  state,
}: {
  state: { label: { ar: string; en: string }; tone?: Tone | undefined };
}) {
  const { locale } = useMarkaz();
  return (
    <Badge tone={state.tone ?? 'neutral'}>{locale.startsWith('ar') ? state.label.ar : state.label.en}</Badge>
  );
}

export function Spinner({
  label,
  size = 'md',
}: {
  label?: string | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
}) {
  const t = useT();
  return (
    <span role="status" className="mk-spinner-wrap">
      <span className={cx('mk-spinner', `mk-spinner--${size}`)} aria-hidden="true" />
      <span className="mk-visually-hidden">{label ?? t('ui.loading')}</span>
    </span>
  );
}

export function Skeleton({ lines = 3, className }: { lines?: number; className?: string | undefined }) {
  return (
    <div className={cx('mk-skeleton', className)} aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="mk-skeleton__line" />
      ))}
    </div>
  );
}

export interface ProgressBarProps {
  value: number;
  label: string;
  tone?: Tone | undefined;
  showValue?: boolean | undefined;
}

export function ProgressBar({ value, label, tone = 'info', showValue = true }: ProgressBarProps) {
  const { format } = useMarkaz();
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="mk-progress">
      <div className="mk-progress__head">
        <span>{label}</span>
        {showValue && <span>{format.percent(v / 100)}</span>}
      </div>
      <div
        className={cx('mk-progress__track', `mk-tone--${tone}`)}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={v}
      >
        <span className="mk-progress__bar" style={{ inlineSize: `${String(v)}%` }} />
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  title?: ReactNode | undefined;
  children?: ReactNode;
  icon?: IconName | undefined;
  action?: ReactNode | undefined;
}

export function EmptyState({ title, children, icon = 'file', action }: EmptyStateProps) {
  const t = useT();
  return (
    <div className="mk-state">
      <span className="mk-state__icon">
        <Icon name={icon} size="xl" />
      </span>
      <p className="mk-state__title">{title ?? t('ui.emptyTitle')}</p>
      {children && <div className="mk-state__text">{children}</div>}
      {action}
    </div>
  );
}

/** Shows a translated message for any error, with a retry button when it makes sense. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: (() => void) | undefined }) {
  const t = useT();
  const e = toAppError(error);
  return (
    <div className="mk-state" role="alert">
      <span className="mk-state__icon mk-tone--danger">
        <Icon name="error" size="xl" />
      </span>
      <p className="mk-state__title">{t('ui.errorTitle')}</p>
      <p className="mk-state__text">{t(e.code === 'internal' ? 'errors.internal' : e.message)}</p>
      {onRetry && (
        <Button variant="secondary" icon="chevronForward" onClick={onRetry}>
          {t('ui.retry')}
        </Button>
      )}
    </div>
  );
}

interface ToastItem {
  id: number;
  tone: Tone;
  message: ReactNode;
}

const ToastContext = createContext<((message: ReactNode, tone?: Tone) => void) | null>(null);

/** Place once near the root. Toasts are announced politely and dismiss themselves. */
export function ToastProvider({ children, durationMs = 5000 }: { children: ReactNode; durationMs?: number }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const next = useRef(1);
  const t = useT();
  const remove = useCallback((id: number) => {
    setItems((list) => list.filter((i) => i.id !== id));
  }, []);
  const show = useCallback(
    (message: ReactNode, tone: Tone = 'success') => {
      const id = next.current++;
      setItems((list) => [...list, { id, tone, message }]);
      setTimeout(() => {
        remove(id);
      }, durationMs);
    },
    [durationMs, remove],
  );
  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <section className="mk-toasts" aria-live="polite" aria-label={t('ui.notifications')}>
        {items.map((i) => (
          <div key={i.id} className={cx('mk-toast', `mk-tone--${i.tone}`)}>
            <Icon name={toneIcon[i.tone]} size="sm" />
            <span>{i.message}</span>
            <button
              type="button"
              className="mk-icon-btn mk-btn--ghost"
              aria-label={t('ui.dismiss')}
              onClick={() => {
                remove(i.id);
              }}
            >
              <Icon name="close" size="sm" />
            </button>
          </div>
        ))}
      </section>
    </ToastContext.Provider>
  );
}

export function useToast(): (message: ReactNode, tone?: Tone) => void {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

/** Keeps a value for screen readers after it changes, e.g. a result count. */
export function LiveRegion({ children }: { children: ReactNode }) {
  const [text, setText] = useState<ReactNode>(null);
  useEffect(() => {
    setText(children);
  }, [children]);
  return (
    <p className="mk-visually-hidden" aria-live="polite">
      {text}
    </p>
  );
}
