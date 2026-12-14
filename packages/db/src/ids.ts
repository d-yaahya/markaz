/** Identifiers: time-ordered UUIDv7 for rows, human-friendly references and short codes. */

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** RFC 9562 UUID version 7: sortable by creation time, good for B-tree indexes. */
export function uuidv7(now: number = Date.now()): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  let ts = now;
  for (let i = 5; i >= 0; i--) {
    b[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  b[6] = 0x70 | ((b[6] ?? 0) & 0x0f);
  b[8] = 0x80 | ((b[8] ?? 0) & 0x3f);
  const h = hex(b);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function uuidv7Time(id: string): Date {
  return new Date(Number.parseInt(id.replace(/-/g, '').slice(0, 12), 16));
}

/** A reference people can read aloud, e.g. `REQ-2026-000123`. */
export function referenceNumber(prefix: string, year: number, sequence: number, width = 6): string {
  return `${prefix}-${String(year)}-${String(sequence).padStart(width, '0')}`;
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Random Crockford base32 code with no ambiguous letters (I, L, O, U), e.g. for QR links. */
export function shortCode(length = 8): string {
  const b = new Uint8Array(length);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => CROCKFORD[x % 32]).join('');
}
