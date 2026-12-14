/** Object storage behind one interface: memory for tests, any S3-compatible service in production. */
import { AppError } from '@markaz/core';
import { signLink, verifyLink } from '@markaz/auth';
import { AwsClient } from 'aws4fetch';

/** Bytes backed by a plain ArrayBuffer, as fetch and Web Crypto require. */
export type Bytes = Uint8Array<ArrayBuffer>;

export interface StoredObject {
  body: Bytes;
  contentType: string;
}

export interface ObjectStorage {
  put: (key: string, body: Bytes, contentType: string) => Promise<void>;
  get: (key: string) => Promise<StoredObject>;
  delete: (key: string) => Promise<void>;
  /** A time-limited URL for direct download, when the backend supports it. */
  presignGet?: ((key: string, ttlSeconds: number) => Promise<string>) | undefined;
}

/** `t/<tenant>/<kind>/<yyyy>/<mm>/<id>.<ext>`: tenant first, so storage policies and deletion can work per tenant. */
export function objectKey(o: { tenantId: string; kind: string; id: string; ext: string; at?: Date }): string {
  const d = o.at ?? new Date();
  for (const part of [o.tenantId, o.kind, o.id, o.ext])
    if (!/^[\w-]+$/.test(part)) throw new Error(`Unsafe key part "${part}"`);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `t/${o.tenantId}/${o.kind}/${String(d.getUTCFullYear())}/${mm}/${o.id}.${o.ext}`;
}

export function createMemoryStorage(): ObjectStorage & { keys: () => string[] } {
  const map = new Map<string, StoredObject>();
  return {
    keys: () => [...map.keys()],
    put: (key, body, contentType) => {
      map.set(key, { body, contentType });
      return Promise.resolve();
    },
    get: (key) => {
      const o = map.get(key);
      return o ? Promise.resolve(o) : Promise.reject(new AppError('notFound'));
    },
    delete: (key) => {
      map.delete(key);
      return Promise.resolve();
    },
  };
}

export interface S3Options {
  /** e.g. `https://s3.example.sa` — any S3-compatible endpoint, including in-country providers and MinIO. */
  endpoint: string;
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  fetch?: typeof fetch | undefined;
}

export function createS3Storage(o: S3Options): ObjectStorage {
  const aws = new AwsClient({
    accessKeyId: o.accessKeyId,
    secretAccessKey: o.secretAccessKey,
    region: o.region,
    service: 's3',
  });
  const doFetch = o.fetch ?? globalThis.fetch.bind(globalThis);
  const url = (key: string): string =>
    `${o.endpoint.replace(/\/+$/, '')}/${o.bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const send = async (req: Request): Promise<Response> => {
    const res = await doFetch(req);
    if (res.status === 404) throw new AppError('notFound');
    if (!res.ok)
      throw new AppError(res.status >= 500 ? 'unavailable' : 'internal', {
        message: `errors.storage`,
        details: { status: res.status },
      });
    return res;
  };
  return {
    put: async (key, body, contentType) => {
      await send(await aws.sign(url(key), { method: 'PUT', body, headers: { 'Content-Type': contentType } }));
    },
    get: async (key) => {
      const res = await send(await aws.sign(url(key), { method: 'GET' }));
      return {
        body: new Uint8Array(await res.arrayBuffer()),
        contentType: res.headers.get('Content-Type') ?? 'application/octet-stream',
      };
    },
    delete: async (key) => {
      await send(await aws.sign(url(key), { method: 'DELETE' }));
    },
    presignGet: async (key, ttl) => {
      const signed = await aws.sign(`${url(key)}?X-Amz-Expires=${String(ttl)}`, {
        method: 'GET',
        aws: { signQuery: true },
      });
      return signed.url;
    },
  };
}

/** A signed, expiring link to a file served through your own API (works with any storage). */
export function fileLink(fileId: string, secret: string, ttlSeconds = 300, now?: Date): Promise<string> {
  return signLink(`/files/${encodeURIComponent(fileId)}`, secret, ttlSeconds, now);
}

export function verifyFileLink(link: string, secret: string, now?: Date): Promise<boolean> {
  return verifyLink(link, secret, now);
}
