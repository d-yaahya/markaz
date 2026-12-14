/** Saudi-specific identifiers. Checks are structural (format and checksum) only. */
import { toLatinDigits } from './text.ts';

/**
 * Normalizes a Saudi mobile number to E.164 (`+9665XXXXXXXX`), accepting
 * `05…`, `5…`, `9665…`, `009665…` and `+9665…`, with spaces, dashes and Arabic digits.
 * Returns null if it isn't one.
 */
export function normalizeSaudiMobile(input: string): string | null {
  const d = toLatinDigits(input).replace(/[\s\-().]/g, '');
  const m = /^(?:\+966|00966|966|0)?(5\d{8})$/.exec(d);
  return m?.[1] ? `+966${m[1]}` : null;
}

/**
 * Saudi national ID (starts with 1) or resident ID / Iqama (starts with 2):
 * 10 digits with a Luhn-style checksum.
 */
export function isSaudiNationalId(input: string): boolean {
  const id = toLatinDigits(input).trim();
  if (!/^[12]\d{9}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let n = Number(id[i]);
    if (i % 2 === 0) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export function nationalIdKind(input: string): 'citizen' | 'resident' | null {
  if (!isSaudiNationalId(input)) return null;
  return toLatinDigits(input).trim().startsWith('1') ? 'citizen' : 'resident';
}
