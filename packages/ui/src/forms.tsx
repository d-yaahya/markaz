/** Fields with labels, hints and errors wired for assistive technology, plus a small form state hook. */
import { validate, type FieldError, type Schema } from '@markaz/core';
import {
  createContext,
  useContext,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cx } from './hooks.ts';
import { useT } from './provider.tsx';

interface FieldContextValue {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode | undefined;
  /** Already translated error text. */
  error?: string | undefined;
  required?: boolean | undefined;
  children: ReactElement;
  className?: string | undefined;
}

export function Field({ label, hint, error, required = false, children, className }: FieldProps) {
  const id = useId();
  const t = useT();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error), required }}>
      <div className={cx('mk-field', error && 'mk-field--invalid', className)}>
        <label className="mk-field__label" htmlFor={id}>
          {label}
          {required ? (
            <span className="mk-field__req" aria-hidden="true">
              {' '}
              *
            </span>
          ) : (
            <span className="mk-field__opt"> ({t('ui.optional')})</span>
          )}
        </label>
        {hint && (
          <p className="mk-field__hint" id={hintId}>
            {hint}
          </p>
        )}
        {children}
        {error && (
          <p className="mk-field__error" id={errorId}>
            {error}
          </p>
        )}
      </div>
    </FieldContext.Provider>
  );
}

function useFieldProps(props: { id?: string | undefined; required?: boolean | undefined }) {
  const f = useContext(FieldContext);
  return {
    id: props.id ?? f?.id,
    'aria-describedby': f?.describedBy,
    'aria-invalid': f?.invalid ? true : undefined,
    required: props.required ?? f?.required,
  };
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx('mk-input', className)} {...useFieldProps(props)} {...props} />;
}

export function Textarea({ className, rows = 4, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cx('mk-input', 'mk-textarea', className)}
      rows={rows}
      {...useFieldProps(props)}
      {...props}
    />
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: readonly { value: string; label: string }[];
  placeholder?: string | undefined;
}

export function Select({ className, options, placeholder, ...props }: SelectProps) {
  return (
    <select className={cx('mk-input', 'mk-select', className)} {...useFieldProps(props)} {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: ReactNode;
}

export function Checkbox({ label, className, ...props }: CheckboxProps) {
  return (
    <label className={cx('mk-check', className)}>
      <input type="checkbox" {...props} />
      <span>{label}</span>
    </label>
  );
}

export function Switch({ label, className, ...props }: CheckboxProps) {
  return (
    <label className={cx('mk-check', 'mk-switch', className)}>
      <input type="checkbox" role="switch" {...props} />
      <span className="mk-switch__track" aria-hidden="true" />
      <span>{label}</span>
    </label>
  );
}

export interface RadioGroupProps {
  legend: ReactNode;
  name: string;
  value: string | undefined;
  onChange: (value: string) => void;
  options: readonly { value: string; label: ReactNode; hint?: ReactNode }[];
  error?: string | undefined;
  required?: boolean | undefined;
}

export function RadioGroup({ legend, name, value, onChange, options, error, required }: RadioGroupProps) {
  const id = useId();
  return (
    <fieldset
      className={cx('mk-field', 'mk-fieldset', error && 'mk-field--invalid')}
      aria-describedby={error ? `${id}-error` : undefined}
      aria-required={required}
    >
      <legend className="mk-field__label">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className="mk-check mk-radio">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={value === o.value}
            onChange={() => {
              onChange(o.value);
            }}
          />
          <span>
            {o.label}
            {o.hint && <span className="mk-field__hint">{o.hint}</span>}
          </span>
        </label>
      ))}
      {error && (
        <p className="mk-field__error" id={`${id}-error`}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

export interface UseFormOptions<T> {
  schema: Schema<T>;
  initial: Partial<Record<keyof T, unknown>>;
  onSubmit: (values: T) => Promise<void> | void;
}

/** Form state validated by a @markaz/core schema; errors come back translated. */
export function useForm<T>({ schema, initial, onSubmit }: UseFormOptions<T>) {
  const t = useT();
  const [values, setValues] = useState<Record<string, unknown>>(initial as Record<string, unknown>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const toMessages = (fields: FieldError[]): Record<string, string> =>
    Object.fromEntries(fields.map((f) => [f.path, t(f.message, f.params)]));

  return {
    values,
    errors,
    submitting,
    setValue: (name: keyof T & string, value: unknown) => {
      setValues((v) => ({ ...v, [name]: value }));
    },
    /** Props for an Input/Textarea/Select bound to `name`. */
    bind: (name: keyof T & string) => ({
      name,
      value: (values[name] as string | number | undefined) ?? '',
      onChange: (e: { target: { value: string } }) => {
        setValues((v) => ({ ...v, [name]: e.target.value }));
      },
    }),
    /** Props for the Field wrapping `name`. */
    error: (name: keyof T & string) => errors[name],
    handleSubmit: async (e?: { preventDefault: () => void }) => {
      e?.preventDefault();
      const r = validate(schema, values);
      if (!r.ok) {
        setErrors(toMessages(r.error.fields));
        return;
      }
      setErrors({});
      setSubmitting(true);
      try {
        await onSubmit(r.value);
      } finally {
        setSubmitting(false);
      }
    },
    setServerErrors: (fields: FieldError[]) => {
      setErrors(toMessages(fields));
    },
  };
}
