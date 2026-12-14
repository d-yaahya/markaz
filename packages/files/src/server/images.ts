/**
 * Image processing with `sharp`: normalize orientation, strip metadata (GPS
 * and device data), resize, convert to WebP, make thumbnails and watermarks.
 */
import sharp from 'sharp';

export interface ProcessOptions {
  maxWidth?: number | undefined;
  maxHeight?: number | undefined;
  format?: 'webp' | 'jpeg' | 'png' | undefined;
  quality?: number | undefined;
  /** Text burned into the bottom corner, e.g. a reference and date. */
  watermark?: string | undefined;
}

export interface ProcessedImage {
  data: Buffer;
  width: number;
  height: number;
  format: string;
  bytes: number;
}

const escapeXml = (s: string): string => s.replace(/[<>&'"]/g, (c) => `&#${String(c.charCodeAt(0))};`);

export async function processImage(input: Uint8Array, o: ProcessOptions = {}): Promise<ProcessedImage> {
  let img = sharp(input, { failOn: 'error' })
    .rotate()
    .resize({
      width: o.maxWidth ?? 2048,
      height: o.maxHeight ?? 2048,
      fit: 'inside',
      withoutEnlargement: true,
    });
  if (o.watermark) {
    const meta = await sharp(input)
      .rotate()
      .resize({
        width: o.maxWidth ?? 2048,
        height: o.maxHeight ?? 2048,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .toBuffer({ resolveWithObject: true });
    const w = meta.info.width;
    const size = Math.max(14, Math.round(w / 40));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(size * 2)}"><text x="${String(w - size)}" y="${String(size * 1.4)}" font-size="${String(size)}" font-family="sans-serif" text-anchor="end" fill="white" stroke="black" stroke-width="${String(size / 12)}" paint-order="stroke" direction="rtl">${escapeXml(o.watermark)}</text></svg>`;
    img = sharp(meta.data).composite([{ input: Buffer.from(svg), gravity: 'south' }]);
  }
  const format = o.format ?? 'webp';
  const quality = o.quality ?? 80;
  const out = await (
    format === 'webp'
      ? img.webp({ quality })
      : format === 'jpeg'
        ? img.jpeg({ quality, mozjpeg: true })
        : img.png()
  ).toBuffer({ resolveWithObject: true });
  return {
    data: out.data,
    width: out.info.width,
    height: out.info.height,
    format: out.info.format,
    bytes: out.info.size,
  };
}

export function thumbnail(input: Uint8Array, size = 320): Promise<ProcessedImage> {
  return processImage(input, { maxWidth: size, maxHeight: size, quality: 70 });
}

/** Whether EXIF data holds a GPS block (tag 0x8825 in IFD0). */
export function exifHasGps(exif: Buffer | undefined): boolean {
  if (!exif) return false;
  const start = exif.subarray(0, 6).toString('latin1') === 'Exif\0\0' ? 6 : 0;
  const tiff = exif.subarray(start);
  if (tiff.length < 8) return false;
  const le = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (o: number): number => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number): number => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return false;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const entry = ifd + 2 + i * 12;
    if (entry + 2 > tiff.length) return false;
    if (u16(entry) === 0x8825) return true;
  }
  return false;
}

export async function imageInfo(
  input: Uint8Array,
): Promise<{ width: number; height: number; format: string; hasGps: boolean }> {
  const m = await sharp(input).metadata();
  return {
    width: m.width,
    height: m.height,
    format: m.format,
    hasGps: exifHasGps(m.exif),
  };
}
