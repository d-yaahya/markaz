/**
 * One-time codes. TOTP (RFC 6238) for authenticator apps, and short numeric
 * codes sent by SMS or email, stored only as hashes with expiry and attempt limits.
 */
import { hmac, randomBytes, sha256, timingSafeEqual, type Bytes } from './crypto.ts';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) out += B32.charAt((value << (5 - bits)) & 31);
  return out;
}

export function base32Decode(input: string): Bytes {
  const clean = input.toUpperCase().replace(/=+$|\s/g, '');
  const out: number[] = [];
  let bits = 0;
  let value = 0;
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error('Invalid base32');
    value = (value << 5) | i;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export interface TotpOptions {
  digits?: number | undefined;
  periodSeconds?: number | undefined;
  algorithm?: 'SHA-1' | 'SHA-256' | undefined;
}

export async function hotp(
  secret: Bytes,
  counter: number,
  digits = 6,
  algorithm: 'SHA-1' | 'SHA-256' = 'SHA-1',
): Promise<string> {
  const msg = new Uint8Array(8);
  let c = counter;
  for (let i = 7; i >= 0; i--) {
    msg[i] = c & 255;
    c = Math.floor(c / 256);
  }
  const mac = await hmac(algorithm, secret, msg);
  const offset = (mac[mac.length - 1] ?? 0) & 15;
  const bin =
    (((mac[offset] ?? 0) & 127) << 24) |
    ((mac[offset + 1] ?? 0) << 16) |
    ((mac[offset + 2] ?? 0) << 8) |
    (mac[offset + 3] ?? 0);
  return String(bin % 10 ** digits).padStart(digits, '0');
}

export function totp(secret: Bytes, at: Date = new Date(), o: TotpOptions = {}): Promise<string> {
  return hotp(
    secret,
    Math.floor(at.getTime() / 1000 / (o.periodSeconds ?? 30)),
    o.digits ?? 6,
    o.algorithm ?? 'SHA-1',
  );
}

/** Accepts codes from `window` steps before or after now, to allow for clock drift. */
export async function verifyTotp(
  secret: Bytes,
  code: string,
  at: Date = new Date(),
  o: TotpOptions & { window?: number } = {},
): Promise<boolean> {
  const period = o.periodSeconds ?? 30;
  const step = Math.floor(at.getTime() / 1000 / period);
  let ok = false;
  for (let w = -(o.window ?? 1); w <= (o.window ?? 1); w++)
    ok = timingSafeEqual(await hotp(secret, step + w, o.digits ?? 6, o.algorithm ?? 'SHA-1'), code) || ok;
  return ok;
}

export function generateTotpSecret(bytes = 20): string {
  return base32Encode(randomBytes(bytes));
}

/** URI for QR enrollment in authenticator apps. */
export function totpUri(o: { secret: string; account: string; issuer: string }): string {
  const label = encodeURIComponent(`${o.issuer}:${o.account}`);
  return `otpauth://totp/${label}?secret=${o.secret}&issuer=${encodeURIComponent(o.issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export interface OtpRecord {
  hash: string;
  expiresAt: string;
  attempts: number;
  maxAttempts: number;
}

export type OtpCheck = 'valid' | 'invalid' | 'expired' | 'locked';

/** A random numeric code to send, and the record to store (only the hash). */
export async function createOtp(o: {
  pepper: string;
  digits?: number;
  ttlSeconds?: number;
  maxAttempts?: number;
  now?: Date;
}): Promise<{ code: string; record: OtpRecord }> {
  const digits = o.digits ?? 6;
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  const code = String((n[0] ?? 0) % 10 ** digits).padStart(digits, '0');
  const now = o.now ?? new Date();
  return {
    code,
    record: {
      hash: await sha256(`${o.pepper}:${code}`),
      expiresAt: new Date(now.getTime() + (o.ttlSeconds ?? 300) * 1000).toISOString(),
      attempts: 0,
      maxAttempts: o.maxAttempts ?? 5,
    },
  };
}

/** Checks a code. Persist the returned record: it counts the attempt. */
export async function checkOtp(
  record: OtpRecord,
  code: string,
  pepper: string,
  now: Date = new Date(),
): Promise<{ result: OtpCheck; record: OtpRecord }> {
  if (record.attempts >= record.maxAttempts) return { result: 'locked', record };
  const next = { ...record, attempts: record.attempts + 1 };
  if (new Date(record.expiresAt) <= now) return { result: 'expired', record: next };
  const match = timingSafeEqual(await sha256(`${pepper}:${code}`), record.hash);
  return { result: match ? 'valid' : 'invalid', record: next };
}
