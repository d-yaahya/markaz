import { AppError, createRouter, defineEndpoint } from '@markaz/core';
import { describe, expect, it } from 'vitest';
import {
  base32Decode,
  base32Encode,
  checkOtp,
  createAccess,
  createAuditEntry,
  createOtp,
  createTokenService,
  defineRoles,
  hotp,
  isOwner,
  maskEmail,
  maskName,
  maskNationalId,
  maskPhone,
  redact,
  requireAuth,
  requirePermission,
  sessionState,
  signLink,
  totp,
  verifyAuditChain,
  verifyLink,
  verifyTotp,
  type Actor,
} from './index.ts';

const roles = defineRoles({
  viewer: { label: { ar: 'مطّلع', en: 'Viewer' }, permissions: ['request.read'] },
  agent: {
    label: { ar: 'موظف', en: 'Agent' },
    permissions: ['request.create', 'request.update'],
    inherits: ['viewer'],
  },
  supervisor: { label: { ar: 'مشرف', en: 'Supervisor' }, permissions: ['request.*'], inherits: ['agent'] },
});

// A ministry (m) with two branches (b1, b2).
const parents: Record<string, string> = { b1: 'm', b2: 'm' };
const access = createAccess({
  roles,
  ancestors: (org) => (parents[org] ? [parents[org]] : []),
  policies: {
    'request.update': ({ actor, resource }: { actor: Actor; resource: { created_by: string } | undefined }) =>
      isOwner(actor, resource) || access.rolesIn(actor, 'b1').includes('supervisor'),
  },
});

const agent: Actor = { userId: 'u1', memberships: [{ orgId: 'b1', roles: ['agent'] }] };
const regional: Actor = {
  userId: 'u2',
  memberships: [{ orgId: 'm', roles: ['supervisor'], scope: 'subtree' }],
};
const hq: Actor = { userId: 'u3', memberships: [{ orgId: 'm', roles: ['supervisor'] }] };

describe('access control', () => {
  it('expands inherited roles and wildcards', () => {
    expect(access.can(agent, 'request.read', { orgId: 'b1' })).toBe(true);
    expect(access.can(agent, 'request.approve', { orgId: 'b1' })).toBe(false);
    expect(access.can(regional, 'request.approve', { orgId: 'b1' })).toBe(true);
  });

  it('isolates organizations unless the membership covers the subtree', () => {
    expect(access.can(agent, 'request.read', { orgId: 'b2' })).toBe(false);
    expect(access.can(regional, 'request.read', { orgId: 'b2' })).toBe(true);
    expect(access.can(hq, 'request.read', { orgId: 'b2' })).toBe(false);
  });

  it('applies policies after the role check', () => {
    expect(access.can(agent, 'request.update', { orgId: 'b1', resource: { created_by: 'u1' } })).toBe(true);
    expect(access.can(agent, 'request.update', { orgId: 'b1', resource: { created_by: 'other' } })).toBe(
      false,
    );
    expect(() => {
      access.assert(agent, 'request.delete', { orgId: 'b1' });
    }).toThrow(AppError);
  });
});

describe('masking', () => {
  it('masks personal data', () => {
    expect(maskEmail('sara@example.com')).toBe('s•••@example.com');
    expect(maskPhone('+966501234567')).toBe('+9665••••4567');
    expect(maskNationalId('1012345678')).toBe('1•••••••78');
    expect(maskName('سارة محمد العتيبي')).toBe('سارة ع.');
    expect(redact({ user: { name: 'x', password: 'p', tokens: [{ token: 't' }] } })).toEqual({
      user: { name: 'x', password: '[redacted]', tokens: [{ token: '[redacted]' }] },
    });
  });
});

describe('audit chain', () => {
  it('records diffs, redacts secrets and detects tampering', async () => {
    const base = { tenantId: 't1', actorId: 'u1', target: { type: 'request', id: 'r1' } };
    const e1 = await createAuditEntry({
      ...base,
      action: 'request.create',
      after: { title: 'أ', status: 'open' },
    });
    const e2 = await createAuditEntry(
      {
        ...base,
        action: 'request.update',
        before: { status: 'open', password: 'old', version: 1 },
        after: { status: 'closed', password: 'new', version: 2 },
      },
      e1.hash,
    );
    expect(e2.changes).toEqual([
      { field: 'password', from: '[redacted]', to: '[redacted]' },
      { field: 'status', from: 'open', to: 'closed' },
    ]);
    expect(await verifyAuditChain([e1, e2])).toEqual({ valid: true, brokenAt: null });
    const forged = { ...e1, actorId: 'someone-else' };
    expect(await verifyAuditChain([forged, e2])).toEqual({ valid: false, brokenAt: 0 });
    expect((await verifyAuditChain([e2])).valid).toBe(false);
  });
});

describe('one-time codes', () => {
  const rfcSecret = new TextEncoder().encode('12345678901234567890');

  it('matches RFC 4226 and RFC 6238 test vectors', async () => {
    expect(await hotp(rfcSecret, 0)).toBe('755224');
    expect(await hotp(rfcSecret, 9)).toBe('520489');
    expect(await totp(rfcSecret, new Date(59_000), { digits: 8 })).toBe('94287082');
    expect(await totp(rfcSecret, new Date(1_111_111_109_000), { digits: 8 })).toBe('07081804');
  });

  it('verifies with a drift window and round-trips base32', async () => {
    const at = new Date(1_700_000_000_000);
    const code = await totp(rfcSecret, new Date(at.getTime() - 30_000));
    expect(await verifyTotp(rfcSecret, code, at)).toBe(true);
    expect(await verifyTotp(rfcSecret, code, at, { window: 0 })).toBe(false);
    expect(base32Decode(base32Encode(rfcSecret))).toEqual(rfcSecret);
    expect(base32Encode(rfcSecret)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  });

  it('stores only a hash and limits attempts and time', async () => {
    const now = new Date('2026-12-14T10:00:00Z');
    const { code, record } = await createOtp({ pepper: 'pep', now, maxAttempts: 2 });
    expect(record.hash).not.toContain(code);
    const wrong = await checkOtp(record, code === '000000' ? '111111' : '000000', 'pep', now);
    expect(wrong.result).toBe('invalid');
    expect((await checkOtp(wrong.record, code, 'pep', now)).result).toBe('valid');
    expect((await checkOtp({ ...record, attempts: 2 }, code, 'pep', now)).result).toBe('locked');
    expect((await checkOtp(record, code, 'pep', new Date(now.getTime() + 301_000))).result).toBe('expired');
  });
});

describe('tokens, links and sessions', () => {
  const tokens = createTokenService({ secret: 'x'.repeat(32), issuer: 'markaz', audience: 'app' });

  it('signs and verifies tokens, rejecting tampering', async () => {
    const t = await tokens.sign({ sub: 'u1', org: 'b1' });
    expect((await tokens.verify(t)).org).toBe('b1');
    await expect(tokens.verify(t.slice(0, -2) + 'xx')).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(() => createTokenService({ secret: 'short', issuer: 'i', audience: 'a' })).toThrow();
  });

  it('signs expiring links', async () => {
    const now = new Date('2026-12-14T10:00:00Z');
    const link = await signLink('/files/abc?download=1', 's3cret', 60, now);
    expect(await verifyLink(link, 's3cret', now)).toBe(true);
    expect(await verifyLink(link.replace('abc', 'abd'), 's3cret', now)).toBe(false);
    expect(await verifyLink(link, 's3cret', new Date(now.getTime() + 61_000))).toBe(false);
  });

  it('expires idle and old sessions', () => {
    const start = new Date('2026-12-14T08:00:00Z');
    const s = {
      startedAt: start,
      lastSeenAt: start,
      accessExpiresAt: new Date(start.getTime() + 15 * 60000),
    };
    expect(sessionState(s, new Date(start.getTime() + 5 * 60000))).toBe('active');
    expect(sessionState(s, new Date(start.getTime() + 11 * 60000))).toBe('refresh');
    expect(sessionState(s, new Date(start.getTime() + 31 * 60000))).toBe('idle');
    expect(
      sessionState(
        { ...s, lastSeenAt: new Date(start.getTime() + 12 * 3600000) },
        new Date(start.getTime() + 12 * 3600000),
      ),
    ).toBe('expired');
  });

  it('guards API endpoints', async () => {
    const router = createRouter({
      versions: {
        v1: {
          endpoints: [
            defineEndpoint({
              method: 'GET',
              path: '/secret',
              middleware: [
                requireAuth(tokens, (id) => Promise.resolve(id === 'u1' ? agent : null)),
                requirePermission(access, 'request.read'),
              ],
              handler: () => Promise.resolve('ok'),
            }),
          ],
        },
      },
    });
    const call = (token?: string, org?: string) =>
      router.handle(
        new Request('https://x/api/v1/secret', {
          headers: {
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(org ? { 'X-Org-Id': org } : {}),
          },
        }),
      );
    expect((await call()).status).toBe(401);
    expect((await call(await tokens.sign({ sub: 'u1' }), 'b2')).status).toBe(403);
    expect((await call(await tokens.sign({ sub: 'u1' }), 'b1')).status).toBe(200);
  });
});
