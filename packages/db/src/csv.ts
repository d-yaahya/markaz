/** CSV import and export (RFC 4180) that opens correctly in Excel with Arabic text. */

export interface CsvColumn<T> {
  key: keyof T & string;
  header: string;
  format?: ((value: T[keyof T], row: T) => string) | undefined;
}

/**
 * Cells starting with = + - @ are prefixed with an apostrophe so spreadsheets
 * don't run them as formulas (CSV injection).
 */
function text(value: unknown): string {
  switch (typeof value) {
    case 'string':
      return value;
    case 'number':
    case 'bigint':
    case 'boolean':
      return String(value);
    case 'object':
      return value === null ? '' : value instanceof Date ? value.toISOString() : JSON.stringify(value);
    default:
      return '';
  }
}

function cell(value: unknown, delimiter: string): string {
  let s = text(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /["\r\n]/.test(s) || s.includes(delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T extends object>(
  rows: readonly T[],
  columns: readonly CsvColumn<T>[],
  options: { bom?: boolean; delimiter?: string } = {},
): string {
  const d = options.delimiter ?? ',';
  const lines = [
    columns.map((c) => cell(c.header, d)).join(d),
    ...rows.map((row) =>
      columns.map((c) => cell(c.format ? c.format(row[c.key], row) : row[c.key], d)).join(d),
    ),
  ];
  return (options.bom === false ? '' : '﻿') + lines.join('\r\n') + '\r\n';
}

export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.startsWith('\uFEFF') ? text.slice(1) : text;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charAt(i);
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Parses with the first row as headers. */
export function parseCsvObjects(text: string, delimiter = ','): Record<string, string>[] {
  const [headers = [], ...rows] = parseCsv(text, delimiter);
  return rows
    .filter((r) => r.some((v) => v.trim() !== ''))
    .map((r) => Object.fromEntries(headers.map((h, i) => [h.trim(), r[i] ?? ''])));
}
