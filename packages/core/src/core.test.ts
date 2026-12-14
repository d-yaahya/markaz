import { describe, expect, it, vi } from 'vitest';
import {
  AppError,
  backoffDelay,
  createCache,
  createFormatter,
  createI18n,
  createRateLimiter,
  defineConfig,
  defineFlags,
  defineSettings,
  failure,
  fields,
  isEnabled,
  isSaudiNationalId,
  mergeMessages,
  nationalIdKind,
  normalizeArabic,
  normalizeSaudiMobile,
  resolveSettings,
  retry,
  route,
  securityHeaders,
  slugify,
  toArabicDigits,
  toLatinDigits,
  validate,
  z,
  coreMessages,
  detectDirection,
} from './index.ts';

/** Builds a valid ID from 9 digits by computing the check digit. */
function withCheckDigit(nine: string): string {
  for (let d = 0; d <= 9; d++) if (isSaudiNationalId(nine + String(d))) return nine + String(d);
  throw new Error('no check digit');
}

describe('errors and responses', () => {
  it('maps codes to statuses and hides internal details', () => {
    expect(new AppError('forbidden').status).toBe(403);
    expect(new AppError('rateLimited').retryable).toBe(true);
    const body = failure(new Error('SELECT * FROM secrets failed'), 'req-1');
    expect(body.error).toEqual({ code: 'internal', message: 'errors.internal', requestId: 'req-1' });
  });
});

describe('validation', () => {
  const schema = z.object({
    name: z.string().min(2),
    mobile: fields.saudiMobile,
    email: fields.email.optional(),
  });

  it('returns field errors as i18n keys with params', () => {
    const r = validate(schema, { name: 'a', mobile: '123' });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.fields).toEqual([
      { path: 'name', message: 'validation.tooSmall', params: { min: 2 } },
      { path: 'mobile', message: 'validation.saudiMobile' },
    ]);
  });

  it('marks missing fields as required and normalizes valid input', () => {
    const missing = validate(schema, { mobile: '0501234567' });
    expect(!missing.ok && missing.error.fields[0]?.message).toBe('validation.required');
    const r = validate(schema, { name: 'سارة', mobile: '٠٥٠ ١٢٣ ٤٥٦٧' });
    expect(r.ok && r.value.mobile).toBe('+966501234567');
  });
});

describe('Saudi identifiers', () => {
  it('normalizes mobile numbers in every common form', () => {
    for (const v of [
      '0501234567',
      '501234567',
      '+966501234567',
      '00966501234567',
      '966 50 123 4567',
      '٠٥٠١٢٣٤٥٦٧',
    ])
      expect(normalizeSaudiMobile(v)).toBe('+966501234567');
    expect(normalizeSaudiMobile('0401234567')).toBeNull();
    expect(normalizeSaudiMobile('05012345')).toBeNull();
  });

  it('validates national and resident ID checksums', () => {
    const citizen = withCheckDigit('101234567');
    const resident = withCheckDigit('201234567');
    expect(nationalIdKind(citizen)).toBe('citizen');
    expect(nationalIdKind(resident)).toBe('resident');
    const wrong = citizen.slice(0, 9) + String((Number(citizen[9]) + 1) % 10);
    expect(isSaudiNationalId(wrong)).toBe(false);
    expect(isSaudiNationalId('3012345678')).toBe(false);
    expect(isSaudiNationalId(toArabicDigits(citizen))).toBe(true);
  });
});

describe('Arabic text', () => {
  it('normalizes letters, diacritics and digits for search', () => {
    expect(normalizeArabic('مَدْرَسَةُ الأمل ١٢')).toBe(normalizeArabic('مدرسه الامل 12'));
    expect(normalizeArabic('إستشارة')).toBe('استشاره');
    expect(normalizeArabic('مستشفى')).toBe('مستشفي');
  });

  it('converts digits, detects direction and slugifies', () => {
    expect(toLatinDigits('٢٠٢٦')).toBe('2026');
    expect(toArabicDigits('2026')).toBe('٢٠٢٦');
    expect(detectDirection('  طلب رقم 5')).toBe('rtl');
    expect(detectDirection('Order 5')).toBe('ltr');
    expect(slugify('طريق الملك فهد!')).toBe('طريق-الملك-فهد');
  });
});

describe('i18n', () => {
  const messages = mergeMessages(coreMessages.ar, {
    items:
      '{count, plural, =0 {لا توجد طلبات} one {طلب واحد} two {طلبان} few {# طلبات} many {# طلباً} other {# طلب}}',
    hello: 'مرحباً {name}',
  });
  const i18n = createI18n({ locale: 'ar-SA', messages: { ar: messages, en: coreMessages.en } });

  it('picks the right Arabic plural form', () => {
    expect(i18n.t('items', { count: 0 })).toBe('لا توجد طلبات');
    expect(i18n.t('items', { count: 1 })).toBe('طلب واحد');
    expect(i18n.t('items', { count: 2 })).toBe('طلبان');
    expect(i18n.t('items', { count: 3 })).toBe('3 طلبات');
    expect(i18n.t('items', { count: 11 })).toBe('11 طلباً');
    expect(i18n.t('items', { count: 100 })).toBe('100 طلب');
  });

  it('interpolates, falls back and reports missing keys', () => {
    expect(i18n.dir).toBe('rtl');
    expect(i18n.t('hello', { name: 'سارة' })).toBe('مرحباً سارة');
    expect(i18n.t('validation.tooSmall', { min: 3 })).toBe('القيمة أقل من الحد الأدنى (3).');
    const onMissing = vi.fn();
    const en = createI18n({ locale: 'en', messages: { en: coreMessages.en }, onMissing });
    expect(en.t('nope.key')).toBe('nope.key');
    expect(onMissing).toHaveBeenCalledWith('nope.key', 'en');
  });
});

describe('formatting', () => {
  const f = createFormatter();
  const d = new Date('2026-12-14T09:00:00Z');

  it('formats SAR, Hijri and dual dates in Arabic with Latin digits', () => {
    expect(f.currency(1500)).toMatch(/1,?500/);
    expect(f.currency(1500)).toMatch(/ر\.س|SAR|ريال/);
    expect(f.date(d, 'long', 'islamic-umalqura')).toContain('1448');
    expect(f.dual(d)).toMatch(/1448.*2026/);
    expect(f.unit(250, 'square-meter')).toBe('250 م²');
  });

  it('switches numerals and locale', () => {
    expect(createFormatter({ numerals: 'arab' }).number(2026)).toBe('٢٬٠٢٦');
    const en = createFormatter({ locale: 'en-SA' });
    expect(en.relative(new Date(d.getTime() - 2 * 86400000), d)).toBe('2 days ago');
    expect(en.fileSize(1536)).toBe('1.5 kB');
  });
});

describe('retry, cache and rate limiting', () => {
  it('retries retryable errors with backoff, not others', async () => {
    let calls = 0;
    const value = await retry(
      () => {
        calls++;
        if (calls < 3) return Promise.reject(new AppError('unavailable'));
        return Promise.resolve('ok');
      },
      { sleep: () => Promise.resolve() },
    );
    expect([value, calls]).toEqual(['ok', 3]);
    await expect(
      retry(() => Promise.reject(new AppError('forbidden')), { sleep: () => Promise.resolve() }),
    ).rejects.toThrow();
    expect(backoffDelay(3, { jitter: false })).toBe(800);
  });

  it('expires and evicts cache entries and de-duplicates loads', async () => {
    let t = 0;
    const cache = createCache<number>({ max: 2, ttlMs: 100, now: () => t });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect([cache.has('a'), cache.has('b'), cache.has('c')]).toEqual([true, false, true]);
    t = 150;
    expect(cache.get('a')).toBeUndefined();
    const load = vi.fn(() => Promise.resolve(7));
    const [x, y] = await Promise.all([cache.getOrLoad('k', load), cache.getOrLoad('k', load)]);
    expect([x, y, load.mock.calls.length]).toEqual([7, 7, 1]);
  });

  it('limits requests per window', async () => {
    let t = 0;
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    expect((await limiter.check('ip')).allowed).toBe(true);
    expect((await limiter.check('ip')).allowed).toBe(true);
    const third = await limiter.check('ip');
    expect([third.allowed, third.retryAfterSeconds]).toEqual([false, 1]);
    t = 1000;
    expect((await limiter.check('ip')).allowed).toBe(true);
  });
});

describe('config, flags and settings', () => {
  it('fails fast listing invalid variables', () => {
    const schema = z.object({ DATABASE_URL: z.url(), PORT: z.coerce.number().default(3000) });
    expect(defineConfig(schema, { DATABASE_URL: 'postgres://db/app' }).PORT).toBe(3000);
    expect(() => defineConfig(schema, {})).toThrow(/DATABASE_URL/);
  });

  it('targets flags and rolls out deterministically', () => {
    const flags = defineFlags({
      beta: { default: false, orgs: ['org-1'], rollout: 50 },
      prodOnly: { default: true, environments: ['production'] },
    });
    expect(isEnabled(flags, 'beta', { orgId: 'org-1' })).toBe(true);
    expect(isEnabled(flags, 'prodOnly', { environment: 'staging' })).toBe(false);
    const share = Array.from({ length: 1000 }, (_, i) =>
      isEnabled(flags, 'beta', { userId: `u${String(i)}` }),
    ).filter(Boolean).length;
    expect(share).toBeGreaterThan(400);
    expect(share).toBeLessThan(600);
    expect(isEnabled(flags, 'beta', { userId: 'u1' })).toBe(isEnabled(flags, 'beta', { userId: 'u1' }));
  });

  it('layers settings within allowed scopes', () => {
    const defs = defineSettings({
      locale: { default: 'ar', scope: 'user', schema: z.enum(['ar', 'en']) },
      maxUploadMb: { default: 10, scope: 'org' },
    });
    const v = resolveSettings(defs, {
      system: { maxUploadMb: 20 },
      org: { maxUploadMb: 50 },
      user: { maxUploadMb: 999, locale: 'fr' },
    });
    expect(v).toEqual({ locale: 'ar', maxUploadMb: 50 });
  });
});

describe('routes and headers', () => {
  it('builds and matches typed routes', () => {
    const r = route('/requests/:id/comments/:commentId');
    expect(r.path({ id: 'a b', commentId: 3 }, { page: 2, tags: ['x', 'y'], draft: false })).toBe(
      '/requests/a%20b/comments/3?page=2&tags=x&tags=y',
    );
    expect(r.match('/requests/42/comments/7')).toEqual({ id: '42', commentId: '7' });
    expect(r.match('/requests/42')).toBeNull();
  });

  it('ships strict security headers', () => {
    const h = securityHeaders({ permissions: { camera: true } });
    expect(h['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(h['Permissions-Policy']).toBe('camera=(self), geolocation=(), microphone=()');
    expect(h['Strict-Transport-Security']).toContain('max-age');
  });
});
