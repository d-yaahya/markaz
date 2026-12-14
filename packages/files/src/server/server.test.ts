import { createServer } from 'node:net';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { createClamdScanner, imageInfo, processImage, thumbnail } from './index.ts';

describe('image processing', () => {
  it('resizes, converts to WebP, watermarks and strips GPS metadata', async () => {
    const input = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: { r: 120, g: 140, b: 160 } },
    })
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 42/1 49/1' } })
      .toBuffer();
    expect((await imageInfo(input)).hasGps).toBe(true);
    const out = await processImage(input, { watermark: 'REQ-2026-000123 · ٢٠٢٦/١٢/١٤' });
    expect([out.width, out.height, out.format]).toEqual([2048, 1365, 'webp']);
    expect(out.bytes).toBeLessThan(input.length);
    expect((await imageInfo(out.data)).hasGps).toBe(false);
    expect((await thumbnail(input)).width).toBe(320);
  });
});

describe('malware scanning', () => {
  it('speaks the clamd INSTREAM protocol', async () => {
    const server = createServer((socket) => {
      let data = Buffer.alloc(0);
      socket.on('data', (d) => {
        data = Buffer.concat([data, typeof d === 'string' ? Buffer.from(d) : d]);
        if (data.subarray(-4).equals(Buffer.alloc(4)))
          socket.end(data.includes('EICAR') ? 'stream: Eicar-Test-Signature FOUND\0' : 'stream: OK\0');
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as { port: number }).port;
    const scanner = createClamdScanner({ port });
    expect(await scanner.scan(new TextEncoder().encode('hello'))).toEqual({ clean: true });
    expect(await scanner.scan(new TextEncoder().encode('X5O!P%@AP EICAR test'))).toEqual({
      clean: false,
      threat: 'Eicar-Test-Signature',
    });
    server.close();
  });
});
