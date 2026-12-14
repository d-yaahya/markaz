import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from './hooks.ts';
import { Icon, type IconName } from './icons.tsx';
import { useT } from './provider.tsx';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | undefined;
  size?: 'md' | 'lg' | undefined;
  loading?: boolean | undefined;
  icon?: IconName | undefined;
  iconEnd?: IconName | undefined;
  block?: boolean | undefined;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  iconEnd,
  block,
  className,
  disabled,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const t = useT();
  return (
    <button
      type={type}
      className={cx('mk-btn', `mk-btn--${variant}`, `mk-btn--${size}`, block && 'mk-btn--block', className)}
      disabled={disabled ?? loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span className="mk-spinner mk-spinner--sm" aria-hidden="true" />
      ) : (
        icon && <Icon name={icon} size="sm" />
      )}
      <span>{children}</span>
      {iconEnd && !loading && <Icon name={iconEnd} size="sm" />}
      {loading && <span className="mk-visually-hidden">{t('ui.loading')}</span>}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  variant?: 'secondary' | 'ghost' | 'danger' | undefined;
}

export function IconButton({
  icon,
  label,
  variant = 'ghost',
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={cx('mk-icon-btn', `mk-btn--${variant}`, className)}
      aria-label={label}
      title={label}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
}
