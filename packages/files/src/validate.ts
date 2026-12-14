/** File validation from the bytes themselves, never from the name or the browser's claimed type. */

export interface Signature {
  mime: string;
  ext: readonly string[];
  test: (b: Uint8Array) => boolean;
}

const at = (b: Uint8Array, offset: number, bytes: readonly number[]): boolean =>
  bytes.every((v, i) => b[offset + i] === v);
const ascii = (b: Uint8Array, offset: number, s: string): boolean =>
  at(
    b,
    offset,
    Array.from(s, (c) => c.charCodeAt(0)),
  );

export const signatures: readonly Signature[] = [
  { mime: 'image/jpeg', ext: ['jpg', 'jpeg'], test: (b) => at(b, 0, [0xff, 0xd8, 0xff]) },
  {
    mime: 'image/png',
    ext: ['png'],
    test: (b) => at(b, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
  { mime: 'image/gif', ext: ['gif'], test: (b) => ascii(b, 0, 'GIF8') },
  { mime: 'image/webp', ext: ['webp'], test: (b) => ascii(b, 0, 'RIFF') && ascii(b, 8, 'WEBP') },
  {
    mime: 'image/heic',
    ext: ['heic', 'heif'],
    test: (b) => ascii(b, 4, 'ftyp') && ['heic', 'heix', 'mif1', 'msf1'].some((s) => ascii(b, 8, s)),
  },
  {
    mime: 'video/mp4',
    ext: ['mp4', 'm4v', 'mov'],
    test: (b) =>
      ascii(b, 4, 'ftyp') && ['isom', 'mp41', 'mp42', 'avc1', 'qt  ', 'M4V '].some((s) => ascii(b, 8, s)),
  },
  { mime: 'application/pdf', ext: ['pdf'], test: (b) => ascii(b, 0, '%PDF-') },
  {
    mime: 'application/zip',
    ext: ['zip', 'docx', 'xlsx', 'pptx'],
    test: (b) => at(b, 0, [0x50, 0x4b, 0x03, 0x04]),
  },
];

/** Detects the type from the first bytes (16 are enough). */
export function sniffType(head: Uint8Array): Signature | null {
  return signatures.find((s) => s.test(head)) ?? null;
}

export const filePolicies = {
  images: { maxBytes: 15 * 1024 * 1024, allowed: ['image/jpeg', 'image/png', 'image/webp', 'image/heic'] },
  documents: {
    maxBytes: 25 * 1024 * 1024,
    allowed: ['application/pdf', 'application/zip', 'image/jpeg', 'image/png'],
  },
  evidence: {
    maxBytes: 50 * 1024 * 1024,
    allowed: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4'],
  },
} as const;

export interface FilePolicy {
  maxBytes: number;
  allowed: readonly string[];
}

export type FileIssue = 'empty' | 'tooLarge' | 'unknownType' | 'typeNotAllowed' | 'extensionMismatch';

export interface FileCheck {
  ok: boolean;
  issues: FileIssue[];
  mime: string | null;
  /** The extension to store with, derived from the content. */
  ext: string | null;
}

export function checkFile(
  file: { name: string; size: number; head: Uint8Array },
  policy: FilePolicy,
): FileCheck {
  const issues: FileIssue[] = [];
  if (file.size === 0) issues.push('empty');
  if (file.size > policy.maxBytes) issues.push('tooLarge');
  const sig = sniffType(file.head);
  if (!sig) issues.push('unknownType');
  else {
    if (!policy.allowed.includes(sig.mime)) issues.push('typeNotAllowed');
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!sig.ext.includes(ext)) issues.push('extensionMismatch');
  }
  return { ok: issues.length === 0, issues, mime: sig?.mime ?? null, ext: sig?.ext[0] ?? null };
}

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

/** A safe display/download name: keeps Arabic and Latin letters, removes paths and control characters. */
export function sanitizeFilename(name: string, maxLength = 120): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stem = (dot > 0 ? base.slice(0, dot) : base)
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}<>:"|?*]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '');
  const ext =
    dot > 0
      ? base
          .slice(dot + 1)
          .replace(/[^\w]/g, '')
          .toLowerCase()
          .slice(0, 10)
      : '';
  const safeStem = !stem || RESERVED.test(stem) ? 'file' : Array.from(stem).slice(0, maxLength).join('');
  return ext ? `${safeStem}.${ext}` : safeStem;
}
