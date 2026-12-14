/** Masking for personal data in UIs, logs, exports and audit snapshots. */
import { toLatinDigits } from '@markaz/core';

const DOT = '•';

export function maskEmail(email: string): string {
  const [user = '', domain = ''] = email.split('@');
  if (!domain) return DOT.repeat(4);
  return `${user.slice(0, 1)}${DOT.repeat(Math.max(2, user.length - 1))}@${domain}`;
}

/** Keeps the country code and the last 4 digits: `+9665•••••4567`. */
export function maskPhone(phone: string): string {
  const d = toLatinDigits(phone).replace(/[^\d+]/g, '');
  if (d.length < 6) return DOT.repeat(d.length);
  const keepStart = d.startsWith('+') ? 5 : 2;
  return d.slice(0, keepStart) + DOT.repeat(d.length - keepStart - 4) + d.slice(-4);
}

/** Keeps the first digit (citizen or resident) and the last 2. */
export function maskNationalId(id: string): string {
  const d = toLatinDigits(id).trim();
  return d.length < 4 ? DOT.repeat(d.length) : d.slice(0, 1) + DOT.repeat(d.length - 3) + d.slice(-2);
}

/** First name and the initial of the last, skipping the Arabic article: `سارة محمد العتيبي` → `سارة ع.` */
export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1] : undefined;
  if (!last) return first;
  const stem = last.startsWith('ال') && Array.from(last).length > 3 ? last.slice(2) : last;
  return `${first} ${Array.from(stem)[0] ?? ''}.`;
}

export const defaultSensitiveKeys = [
  'password',
  'passwordHash',
  'password_hash',
  'token',
  'secret',
  'otp',
  'code',
  'nationalId',
  'national_id',
  'authorization',
];

/** Deep copy with values at sensitive keys replaced. Safe for cyclic objects. */
export function redact<T>(
  value: T,
  keys: readonly string[] = defaultSensitiveKeys,
  replacement = '[redacted]',
): T {
  const lower = new Set(keys.map((k) => k.toLowerCase()));
  const seen = new WeakSet();
  const walk = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return '[circular]';
    seen.add(v);
    if (v instanceof Date) return v;
    if (Array.isArray(v)) return v.map(walk);
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, lower.has(k.toLowerCase()) ? replacement : walk(x)]),
    );
  };
  return walk(value) as T;
}
