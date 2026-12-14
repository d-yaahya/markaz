import { describe, expect, it } from 'vitest';
import {
  checkFile,
  createMemoryStorage,
  createS3Storage,
  fileLink,
  filePolicies,
  objectKey,
  sanitizeFilename,
  sniffType,
  verifyFileLink,
} from './index.ts';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const pdf = new TextEncoder().encode('%PDF-1.7\n');
const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);

describe('file validation', () => {
  it('detects types from bytes, not names', () => {
    expect(sniffType(png)?.mime).toBe('image/png');
    expect(sniffType(pdf)?.mime).toBe('application/pdf');
    expect(sniffType(exe)).toBeNull();
  });

  it('rejects disguised, oversized and disallowed files', () => {
    expect(checkFile({ name: 'صورة.png', size: 1000, head: png }, filePolicies.images)).toEqual({
      ok: true,
      issues: [],
      mime: 'image/png',
      ext: 'png',
    });
    expect(checkFile({ name: 'photo.jpg', size: 1000, head: exe }, filePolicies.images).issues).toEqual([
      'unknownType',
    ]);
    expect(checkFile({ name: 'doc.jpg', size: 1000, head: pdf }, filePolicies.images).issues).toEqual([
      'typeNotAllowed',
      'extensionMismatch',
    ]);
    expect(
      checkFile({ name: 'big.png', size: 99 * 1024 * 1024, head: png }, filePolicies.images).issues,
    ).toEqual(['tooLarge']);
  });

  it('sanitizes names but keeps Arabic', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeFilename('تقرير  الموقع‮.pdf')).toBe('تقرير الموقع.pdf');
    expect(sanitizeFilename('CON.txt')).toBe('file.txt');
    expect(sanitizeFilename('a<b>:c?.PDF')).toBe('abc.pdf');
  });
});

describe('storage', () => {
  it('builds tenant-first keys and refuses unsafe parts', () => {
    expect(
      objectKey({ tenantId: 't1', kind: 'evidence', id: 'abc', ext: 'webp', at: new Date('2026-12-14') }),
    ).toBe('t/t1/evidence/2026/12/abc.webp');
    expect(() => objectKey({ tenantId: '../x', kind: 'k', id: 'i', ext: 'e' })).toThrow();
  });

  it('stores and reads objects', async () => {
    const s = createMemoryStorage();
    await s.put('k', new Uint8Array([1, 2]), 'image/png');
    expect((await s.get('k')).contentType).toBe('image/png');
    await s.delete('k');
    await expect(s.get('k')).rejects.toMatchObject({ code: 'notFound' });
  });

  it('signs S3 requests for any compatible endpoint', async () => {
    const seen: Request[] = [];
    const s3 = createS3Storage({
      endpoint: 'https://s3.example.sa',
      bucket: 'files',
      region: 'me-central-1',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'secret',
      fetch: (req) => {
        seen.push(req as Request);
        return Promise.resolve(new Response(null, { status: 200 }));
      },
    });
    await s3.put('t/1/a b.png', new Uint8Array([1]), 'image/png');
    expect(seen[0]?.url).toBe('https://s3.example.sa/files/t/1/a%20b.png');
    expect(seen[0]?.headers.get('Authorization')).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE\/\d{8}\/me-central-1\/s3\/aws4_request/,
    );
    const url = await s3.presignGet?.('t/1/a.png', 300);
    expect(url).toContain('X-Amz-Signature=');
    expect(url).toContain('X-Amz-Expires=300');
  });

  it('signs expiring file links', async () => {
    const now = new Date('2026-12-14T10:00:00Z');
    const link = await fileLink('f-1', 'k'.repeat(16), 60, now);
    expect(await verifyFileLink(link, 'k'.repeat(16), now)).toBe(true);
    expect(await verifyFileLink(link, 'k'.repeat(16), new Date(now.getTime() + 120000))).toBe(false);
  });
});
