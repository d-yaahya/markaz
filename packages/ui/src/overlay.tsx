/** Dialogs, confirmations, tooltips and menus with correct focus handling and keyboard support. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from './actions.tsx';
import { cx } from './hooks.ts';
import { Icon, type IconName } from './icons.tsx';
import { useT } from './provider.tsx';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode | undefined;
  children?: ReactNode;
  footer?: ReactNode | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
}

/** Native `<dialog>`: focus is trapped and restored by the browser; Escape closes. */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const t = useT();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={cx('mk-dialog', `mk-dialog--${size}`)}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="mk-dialog__panel">
        <header className="mk-dialog__head">
          <h2 id={`${id}-title`} className="mk-dialog__title">
            {title}
          </h2>
          <button
            type="button"
            className="mk-icon-btn mk-btn--ghost"
            onClick={onClose}
            aria-label={t('ui.close')}
          >
            <Icon name="close" />
          </button>
        </header>
        {description && (
          <p id={`${id}-desc`} className="mk-dialog__desc">
            {description}
          </p>
        )}
        {children && <div className="mk-dialog__body">{children}</div>}
        {footer && <footer className="mk-dialog__foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  title: ReactNode;
  description?: ReactNode | undefined;
  confirmLabel?: string | undefined;
  danger?: boolean | undefined;
  loading?: boolean | undefined;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger,
  loading,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const t = useT();
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            {t('ui.cancel')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel ?? t('ui.confirm')}
          </Button>
        </>
      }
    />
  );
}

/** Supplementary text on hover and focus. Never put essential information only in a tooltip. */
export function Tooltip({ content, children }: { content: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="mk-tooltip"
      onMouseEnter={() => {
        setOpen(true);
      }}
      onMouseLeave={() => {
        setOpen(false);
      }}
      onFocus={() => {
        setOpen(true);
      }}
      onBlur={() => {
        setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setOpen(false);
      }}
      aria-describedby={id}
    >
      {children}
      <span role="tooltip" id={id} className="mk-tooltip__bubble" hidden={!open}>
        {content}
      </span>
    </span>
  );
}

export interface MenuItem {
  id: string;
  label: string;
  icon?: IconName | undefined;
  danger?: boolean | undefined;
  onSelect: () => void;
}

/** A button that opens a list of actions. Arrow keys move, Escape closes and returns focus. */
export function Menu({
  label,
  items,
  icon = 'more',
}: {
  label: string;
  items: readonly MenuItem[];
  icon?: IconName;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const close = (e: MouseEvent) => {
      if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node))
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('mousedown', close);
    };
  }, [open]);

  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') buttons[(i + 1) % buttons.length]?.focus();
    else if (e.key === 'ArrowUp') buttons[(i - 1 + buttons.length) % buttons.length]?.focus();
    else if (e.key === 'Home') buttons[0]?.focus();
    else if (e.key === 'End') buttons[buttons.length - 1]?.focus();
    else if (e.key === 'Escape') {
      setOpen(false);
      button.current?.focus();
    } else return;
    e.preventDefault();
  };

  return (
    <div className="mk-menu">
      <button
        ref={button}
        type="button"
        className="mk-icon-btn mk-btn--ghost"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        <Icon name={icon} />
      </button>
      {open && (
        <ul ref={list} id={id} className="mk-menu__list" onKeyDown={onKey}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={cx('mk-menu__item', item.danger && 'mk-menu__item--danger')}
                onClick={() => {
                  setOpen(false);
                  button.current?.focus();
                  item.onSelect();
                }}
              >
                {item.icon && <Icon name={item.icon} size="sm" />}
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
