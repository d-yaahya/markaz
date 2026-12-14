import { describe, expect, it } from 'vitest';
import {
  AppError,
  createApiClient,
  createRateLimiter,
  createRouter,
  defineEndpoint,
  withRateLimit,
  withSecurityHeaders,
  z,
} from './index.ts';

const items = new Map<string, { id: string; title: string }>();

const router = createRouter({
  middleware: [withSecurityHeaders()],
  versions: {
    v1: {
      sunset: new Date('2027-06-30T00:00:00Z'),
      endpoints: [defineEndpoint({ method: 'GET', path: '/ping', handler: () => Promise.resolve('pong') })],
    },
    v2: {
      endpoints: [
        defineEndpoint({
          method: 'POST',
          path: '/items',
          status: 201,
          input: z.object({ title: z.string().min(3) }),
          handler: ({ input }) => {
            const item = { id: String(items.size + 1), title: input.title };
            items.set(item.id, item);
            return Promise.resolve(item);
          },
        }),
        defineEndpoint({
          method: 'GET',
          path: '/items/:id',
          handler: ({ params }) => {
            const item = items.get(params.id ?? '');
            if (!item) throw new AppError('notFound');
            return Promise.resolve(item);
          },
        }),
        defineEndpoint({
          method: 'GET',
          path: '/limited',
          middleware: [withRateLimit(createRateLimiter({ limit: 1, windowMs: 60000 }))],
          handler: () => Promise.resolve(true),
        }),
      ],
    },
  },
});

const fetchViaRouter: typeof fetch = (input, init) => router.handle(new Request(input, init));

describe('API server and client together', () => {
  const client = createApiClient({
    baseUrl: 'https://app.test',
    version: 'v2',
    fetch: fetchViaRouter,
    getToken: () => 't0k',
    retry: { retries: 0 },
  });

  it('round-trips data through the envelope', async () => {
    const created = await client.post<{ id: string; title: string }>('/items', { title: 'طلب صيانة' });
    expect(created.title).toBe('طلب صيانة');
    expect(await client.get(`/items/${created.id}`)).toEqual(created);
  });

  it('turns server errors into typed client errors', async () => {
    await expect(client.get('/items/999')).rejects.toMatchObject({ code: 'notFound' });
    const err = await client.post('/items', { title: 'x' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).fields[0]).toMatchObject({ path: 'title', message: 'validation.tooSmall' });
  });

  it('sets status, security, version and rate-limit headers', async () => {
    const created = await router.handle(
      new Request('https://app.test/api/v2/items', {
        method: 'POST',
        body: JSON.stringify({ title: 'abc' }),
      }),
    );
    expect(created.status).toBe(201);
    expect(created.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const old = await router.handle(new Request('https://app.test/api/v1/ping'));
    expect(old.headers.get('Deprecation')).toBe('true');
    expect((await router.handle(new Request('https://app.test/api/v2/ping'))).status).toBe(404);
    expect(
      (await router.handle(new Request('https://app.test/api/v2/items/1', { method: 'DELETE' }))).status,
    ).toBe(405);
    await router.handle(new Request('https://app.test/api/v2/limited'));
    const limited = await router.handle(new Request('https://app.test/api/v2/limited'));
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('retries idempotent requests on transient failures', async () => {
    let calls = 0;
    const flaky: typeof fetch = (input, init) => {
      calls++;
      return calls < 2 ? Promise.reject(new TypeError('network down')) : fetchViaRouter(input, init);
    };
    const c = createApiClient({
      baseUrl: 'https://app.test',
      version: 'v1',
      fetch: flaky,
      retry: { retries: 2, minDelayMs: 1 },
    });
    expect(await c.get('/ping')).toBe('pong');
    expect(calls).toBe(2);
  });
});
