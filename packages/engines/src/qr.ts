/** QR codes as SVG (wrapping `qrcode-generator`). Colors follow `currentColor`, so tokens control them. */
import qrcode from 'qrcode-generator';

export type ErrorCorrection = 'L' | 'M' | 'Q' | 'H';

// The library's default byte encoding drops everything outside Latin-1; encode as UTF-8
// so Arabic and other scripts survive.
const utf8 = new TextEncoder();
qrcode.stringToBytes = (s: string) => Array.from(utf8.encode(s));

/** The module grid: `true` is dark. */
export function qrMatrix(text: string, ecc: ErrorCorrection = 'M'): boolean[][] {
  const qr = qrcode(0, ecc);
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/**
 * A crisp, scalable SVG. Use `H` error correction for signs printed outdoors.
 * The quiet zone (`margin`) should stay at 4 modules for reliable scanning.
 */
export function qrSvg(
  text: string,
  o: { ecc?: ErrorCorrection; margin?: number; title?: string } = {},
): string {
  const m = qrMatrix(text, o.ecc ?? 'M');
  const margin = o.margin ?? 4;
  const size = m.length + margin * 2;
  let d = '';
  m.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) d += `M${String(x + margin)} ${String(y + margin)}h1v1h-1z`;
    });
  });
  const title = o.title
    ? `<title>${o.title.replace(/[<&>"]/g, (ch) => `&#${String(ch.charCodeAt(0))};`)}</title>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(size)} ${String(size)}" shape-rendering="crispEdges" role="img">${title}<path fill="currentColor" d="${d}"/></svg>`;
}
