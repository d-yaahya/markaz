/** Outgoing and incoming webhooks: HMAC signatures with timestamps (replay protection) and a delivery schedule. */

const enc = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message))), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}

/** Header value `t=<unix seconds>,v1=<hex hmac of "t.body">`. */
export async function signWebhook(body: string, secret: string, now: Date = new Date()): Promise<string> {
  const t = Math.floor(now.getTime() / 1000);
  return `t=${String(t)},v1=${await hmacHex(secret, `${String(t)}.${body}`)}`;
}

export async function verifyWebhook(
  header: string,
  body: string,
  secret: string,
  o: { toleranceSeconds?: number; now?: Date } = {},
): Promise<boolean> {
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=') as [string, string]));
  const t = Number(parts.t);
  const sig = parts.v1 ?? '';
  if (!Number.isFinite(t)) return false;
  if (Math.abs((o.now ?? new Date()).getTime() / 1000 - t) > (o.toleranceSeconds ?? 300)) return false;
  const expected = await hmacHex(secret, `${String(t)}.${body}`);
  let diff = expected.length ^ sig.length;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  return diff === 0;
}

/** Retry delays for failed deliveries: 1 min, 5 min, 30 min, 2 h, 6 h, 24 h. */
export const deliverySchedule = [60, 300, 1800, 7200, 21600, 86400] as const;

export function nextDeliveryAt(attempt: number, lastAttemptAt: Date): Date | null {
  const delay = deliverySchedule[attempt - 1];
  return delay === undefined ? null : new Date(lastAttemptAt.getTime() + delay * 1000);
}
