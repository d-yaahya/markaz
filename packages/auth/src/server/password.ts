/** Password hashing with scrypt (Node.js built-in) and a simple strength policy. */
import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const scrypt = (password: string, salt: Buffer, keylen: number, o: ScryptOptions): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scryptCb(password.normalize('NFKC'), salt, keylen, o, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

const PARAMS = { N: 16384, r: 8, p: 1 };

/** Returns `scrypt$N$r$p$salt$hash` (base64). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 32, PARAMS);
  return ['scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [alg, n, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(key, expected);
}

export interface PasswordCheck {
  ok: boolean;
  /** i18n keys. */
  problems: string[];
}

export function checkPasswordStrength(password: string, context: readonly string[] = []): PasswordCheck {
  const problems: string[] = [];
  if (Array.from(password).length < 12) problems.push('password.tooShort');
  if (/^(.)\1+$/.test(password) || /^(?:0123456789|1234567890|password|qwerty)/i.test(password))
    problems.push('password.tooCommon');
  const lower = password.toLowerCase();
  if (context.some((c) => c.length >= 3 && lower.includes(c.toLowerCase())))
    problems.push('password.containsPersonalInfo');
  return { ok: problems.length === 0, problems };
}
