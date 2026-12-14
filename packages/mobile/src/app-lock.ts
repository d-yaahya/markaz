/**
 * App lock and secure session storage. Tokens live only in SecureStorage (keychain/keystore);
 * after the app has been in the background longer than the timeout, the user unlocks with
 * biometrics or signs in again.
 */
import { systemClock, type Clock, type SecureStorage } from '@markaz/core';

export interface BiometricAdapter {
  isAvailable: () => Promise<boolean>;
  /** Shows the OS prompt with `reason`; resolves true on success. */
  authenticate: (reason: string) => Promise<boolean>;
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  /** ISO time the access token expires. */
  expiresAt: string;
}

const KEY = 'markaz.session';

export function createSessionStore(storage: SecureStorage) {
  return {
    save: (t: SessionTokens) => storage.set(KEY, JSON.stringify(t)),
    load: async (): Promise<SessionTokens | null> => {
      const raw = await storage.get(KEY);
      if (!raw) return null;
      try {
        const v = JSON.parse(raw) as Partial<SessionTokens>;
        return typeof v.accessToken === 'string' &&
          typeof v.refreshToken === 'string' &&
          typeof v.expiresAt === 'string'
          ? { accessToken: v.accessToken, refreshToken: v.refreshToken, expiresAt: v.expiresAt }
          : null;
      } catch {
        return null;
      }
    },
    clear: () => storage.remove(KEY),
  };
}

export interface AppLockOptions {
  biometric?: BiometricAdapter | undefined;
  /** Lock after this long in the background. Default 5 minutes. */
  timeoutMs?: number | undefined;
  clock?: Clock | undefined;
}

export type LockState = 'unlocked' | 'locked';

export function createAppLock(options: AppLockOptions = {}) {
  const clock = options.clock ?? systemClock;
  const timeout = options.timeoutMs ?? 5 * 60_000;
  let state: LockState = 'locked';
  let backgroundAt: number | null = null;
  const listeners = new Set<(s: LockState) => void>();
  const set = (s: LockState) => {
    if (s === state) return;
    state = s;
    for (const l of listeners) l(s);
  };

  return {
    state: () => state,
    subscribe(listener: (s: LockState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Call after a successful sign-in. */
    unlocked: () => {
      set('unlocked');
    },
    lock: () => {
      set('locked');
    },
    /** Wire to the platform's app-state events. */
    onBackground: () => {
      backgroundAt = clock.now().getTime();
    },
    onForeground: () => {
      if (backgroundAt !== null && clock.now().getTime() - backgroundAt >= timeout) set('locked');
      backgroundAt = null;
    },
    /** Try biometrics; returns false when unavailable or cancelled (fall back to sign-in). */
    async unlockWithBiometrics(reason: string): Promise<boolean> {
      const b = options.biometric;
      if (!b || !(await b.isAvailable())) return false;
      const ok = await b.authenticate(reason);
      if (ok) set('unlocked');
      return ok;
    },
  };
}
