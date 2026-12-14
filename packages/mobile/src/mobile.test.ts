import { createMemoryStorage, fixedClock, route, type NetworkStatus } from '@markaz/core';
import { describe, expect, it } from 'vitest';
import {
  androidAssetLinks,
  appleAppSiteAssociation,
  checkVersion,
  compareVersions,
  createAppLock,
  createDeepLinks,
  createMemoryPermissions,
  createOfflineQueue,
  createSessionStore,
  enforceVersion,
  ensurePermission,
  payloadSize,
  toApns,
  toFcm,
  validateRegistration,
  type QueuedAction,
  type SendResult,
} from './index.ts';

describe('versions', () => {
  it('compares semver', () => {
    expect(compareVersions('1.2.3', '1.2.3')).toBe(0);
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('2.0', '2.0.1')).toBe(-1);
    expect(compareVersions('v3.0.0-beta', '3.0.0')).toBe(0);
    expect(compareVersions('garbage', '1.0.0')).toBe(-1);
  });

  const policy = {
    ios: { minimum: '2.0.0', latest: '2.3.0', storeUrl: 'https://apps.example/app', blocked: ['2.1.0'] },
    android: { minimum: '2.0.0', latest: '2.3.0' },
  };

  it('requires, suggests or accepts', () => {
    expect(checkVersion(policy, 'ios', '1.9.9')).toMatchObject({
      status: 'update-required',
      reason: 'too-old',
      storeUrl: 'https://apps.example/app',
    });
    expect(checkVersion(policy, 'ios', '2.1.0')).toMatchObject({
      status: 'update-required',
      reason: 'blocked',
    });
    expect(checkVersion(policy, 'android', '2.2.0')).toEqual({ status: 'update-available', latest: '2.3.0' });
    expect(checkVersion(policy, 'android', '2.3.0')).toEqual({ status: 'current' });
    expect(checkVersion(policy, 'web', '0.0.1')).toEqual({ status: 'current' });
  });

  it('enforces from request headers', () => {
    expect(
      enforceVersion(policy, new Headers({ 'x-app-platform': 'android', 'x-app-version': '1.0.0' })).status,
    ).toBe('update-required');
    expect(enforceVersion(policy, new Headers()).status).toBe('current');
  });
});

describe('deep links', () => {
  const links = createDeepLinks({
    schemes: ['myapp'],
    hosts: ['app.example.sa'],
    routes: { home: route('/'), ticket: route('/tickets/:id'), profile: route('/users/:id/profile') },
  });

  it('resolves custom-scheme and https links', () => {
    expect(links.resolve('myapp://tickets/42?from=push')).toEqual({
      name: 'ticket',
      params: { id: '42' },
      query: { from: 'push' },
    });
    expect(links.resolve('https://app.example.sa/users/7/profile')).toEqual({
      name: 'profile',
      params: { id: '7' },
      query: {},
    });
    expect(links.resolve('https://app.example.sa/')).toMatchObject({ name: 'home' });
  });

  it('ignores foreign or unknown links', () => {
    expect(links.resolve('https://other.example/tickets/1')).toBeNull();
    expect(links.resolve('https://app.example.sa/nope/1/2/3')).toBeNull();
    expect(links.resolve('not a url')).toBeNull();
  });

  it('builds shareable links that round-trip', () => {
    const url = links.link('ticket', { id: 'ب-12' }, { tab: 'notes' });
    expect(url).toBe('https://app.example.sa/tickets/%D8%A8-12?tab=notes');
    expect(links.resolve(url)).toEqual({ name: 'ticket', params: { id: 'ب-12' }, query: { tab: 'notes' } });
  });

  it('generates the well-known files', () => {
    expect(appleAppSiteAssociation(['TEAM.sa.example.app']).applinks.details[0]?.appIDs).toEqual([
      'TEAM.sa.example.app',
    ]);
    expect(androidAssetLinks('sa.example.app', ['AB:CD'])[0]?.target.package_name).toBe('sa.example.app');
  });
});

describe('push', () => {
  it('validates registrations', () => {
    expect(
      validateRegistration({
        deviceId: 'd1',
        platform: 'ios',
        token: 'a'.repeat(64),
        locale: 'ar',
        appVersion: '1.0.0',
      }),
    ).toEqual([]);
    expect(
      validateRegistration({
        deviceId: '',
        platform: 'ios',
        token: 'short',
        locale: 'ar',
        appVersion: '1.0.0',
      }),
    ).toEqual(['deviceId', 'token']);
  });

  it('maps one message to APNs and FCM', () => {
    const m = {
      title: 'تحديث على طلبك',
      body: 'تم استلام الرد',
      link: 'myapp://tickets/42',
      priority: 'high' as const,
      threadId: 'ticket-42',
      badge: 3,
    };
    const apns = toApns(m);
    expect(apns.headers['apns-priority']).toBe('10');
    expect(apns.body.aps).toMatchObject({
      alert: { title: 'تحديث على طلبك' },
      badge: 3,
      'thread-id': 'ticket-42',
    });
    expect(apns.body.link).toBe('myapp://tickets/42');
    const fcm = toFcm(m, 'tok');
    expect(fcm.message.android.priority).toBe('HIGH');
    expect(fcm.message.data.link).toBe('myapp://tickets/42');
    expect(payloadSize(m)).toBeLessThan(4096);
  });
});

describe('permissions', () => {
  it('explains, then asks', async () => {
    const p = createMemoryPermissions({});
    const asked: string[] = [];
    const r = await ensurePermission(p.adapter, 'camera', {
      explain: (k) => {
        asked.push(k);
        return Promise.resolve(true);
      },
    });
    expect(r).toEqual({ ok: true, state: 'granted' });
    expect(asked).toEqual(['camera']);
    expect(p.requested).toEqual(['camera']);
  });

  it('does not ask when the user declines the explanation', async () => {
    const p = createMemoryPermissions({});
    const r = await ensurePermission(p.adapter, 'location', { explain: () => Promise.resolve(false) });
    expect(r.ok).toBe(false);
    expect(p.requested).toEqual([]);
  });

  it('points to settings when blocked', async () => {
    const p = createMemoryPermissions({ camera: 'blocked' });
    expect(await ensurePermission(p.adapter, 'camera')).toEqual({
      ok: false,
      state: 'blocked',
      canOpenSettings: true,
    });
  });

  it('skips the prompt when already granted', async () => {
    const p = createMemoryPermissions({ notifications: 'granted' });
    await ensurePermission(p.adapter, 'notifications');
    expect(p.requested).toEqual([]);
  });
});

describe('app lock and session', () => {
  it('stores tokens and rejects corrupt data', async () => {
    const storage = createMemoryStorage();
    const s = createSessionStore(storage);
    expect(await s.load()).toBeNull();
    await s.save({ accessToken: 'a', refreshToken: 'r', expiresAt: '2030-01-01T00:00:00Z' });
    expect((await s.load())?.refreshToken).toBe('r');
    await storage.set('markaz.session', '{bad');
    expect(await s.load()).toBeNull();
    await s.clear();
    expect(await storage.keys()).toEqual([]);
  });

  it('locks after the background timeout and unlocks with biometrics', async () => {
    const clock = fixedClock('2026-01-01T00:00:00Z');
    let allow = true;
    const lock = createAppLock({
      clock,
      timeoutMs: 60_000,
      biometric: { isAvailable: () => Promise.resolve(true), authenticate: () => Promise.resolve(allow) },
    });
    const seen: string[] = [];
    lock.subscribe((s) => seen.push(s));
    lock.unlocked();
    lock.onBackground();
    clock.advance(30_000);
    lock.onForeground();
    expect(lock.state()).toBe('unlocked');
    lock.onBackground();
    clock.advance(61_000);
    lock.onForeground();
    expect(lock.state()).toBe('locked');
    allow = false;
    expect(await lock.unlockWithBiometrics('افتح التطبيق')).toBe(false);
    allow = true;
    expect(await lock.unlockWithBiometrics('افتح التطبيق')).toBe(true);
    expect(seen).toEqual(['unlocked', 'locked', 'unlocked']);
  });

  it('falls back when biometrics are missing', async () => {
    expect(await createAppLock().unlockWithBiometrics('x')).toBe(false);
  });
});

function fakeNetwork(initial: boolean) {
  let online = initial;
  const listeners = new Set<(o: boolean) => void>();
  const network: NetworkStatus = {
    isOnline: () => online,
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  return {
    network,
    set: (o: boolean) => {
      online = o;
      for (const l of listeners) l(o);
    },
  };
}

describe('offline queue', () => {
  it('keeps actions offline and sends them in order when back online', async () => {
    const storage = createMemoryStorage();
    const net = fakeNetwork(false);
    const sent: string[] = [];
    const q = createOfflineQueue({
      storage,
      network: net.network,
      send: (a) => {
        sent.push(a.type);
        return Promise.resolve('sent');
      },
    });
    await q.enqueue('report.create', { text: 'حفرة في الطريق' });
    await q.enqueue('photo.upload', { n: 1 });
    expect(await q.pending()).toHaveLength(2);
    net.set(true);
    expect(await q.flush()).toEqual({ sent: 2, remaining: 0 });
    expect(sent).toEqual(['report.create', 'photo.upload']);
  });

  it('retries, then gives up after maxAttempts, and drops rejected actions', async () => {
    const net = fakeNetwork(true);
    const results: SendResult[] = ['retry', 'retry', 'drop', 'sent'];
    const seen: QueuedAction[] = [];
    const q = createOfflineQueue({
      storage: createMemoryStorage(),
      network: net.network,
      maxAttempts: 2,
      send: (a) => {
        seen.push(a);
        return Promise.resolve(results.shift() ?? 'sent');
      },
    });
    net.set(false);
    await q.enqueue('a', 1);
    await q.enqueue('b', 2);
    await q.enqueue('c', 3);
    net.set(true);
    await q.flush(); // a: retry (1)
    await q.flush(); // a: retry (2) -> dropped after max
    expect((await q.pending()).map((a) => a.type)).toEqual(['b', 'c']);
    expect(await q.flush()).toEqual({ sent: 1, remaining: 0 }); // b dropped, c sent
  });

  it('flushes automatically on reconnect', async () => {
    const net = fakeNetwork(false);
    let count = 0;
    const q = createOfflineQueue({
      storage: createMemoryStorage(),
      network: net.network,
      send: () => {
        count++;
        return Promise.resolve('sent');
      },
    });
    const stop = q.start();
    await q.enqueue('x', null);
    net.set(true);
    await q.flush();
    expect(count).toBe(1);
    stop();
  });
});
