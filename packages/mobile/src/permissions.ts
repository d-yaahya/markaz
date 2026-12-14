/**
 * Device permissions flow, same on iOS and Android: explain first, ask once, and when the
 * user has said "don't ask again" send them to settings instead of failing silently.
 */

export type PermissionKind = 'camera' | 'location' | 'notifications' | 'photos' | 'microphone' | 'biometrics';
export type PermissionState = 'granted' | 'limited' | 'denied' | 'blocked' | 'unavailable' | 'undetermined';

/** Implemented per platform (for example with Expo or React Native modules). */
export interface PermissionsAdapter {
  check: (kind: PermissionKind) => Promise<PermissionState>;
  request: (kind: PermissionKind) => Promise<PermissionState>;
  openSettings: () => Promise<void>;
}

export type PermissionOutcome =
  | { ok: true; state: 'granted' | 'limited' }
  | { ok: false; state: 'denied' | 'blocked' | 'unavailable'; canOpenSettings: boolean };

export interface EnsureOptions {
  /** Show why the app needs it before the OS prompt. Resolve false if the user declines. */
  explain?: ((kind: PermissionKind) => Promise<boolean>) | undefined;
}

export async function ensurePermission(
  adapter: PermissionsAdapter,
  kind: PermissionKind,
  options: EnsureOptions = {},
): Promise<PermissionOutcome> {
  let state = await adapter.check(kind);
  if (state === 'undetermined' || state === 'denied') {
    if (options.explain && !(await options.explain(kind)))
      return { ok: false, state: 'denied', canOpenSettings: false };
    state = await adapter.request(kind);
  }
  return toOutcome(state);
}

function toOutcome(state: PermissionState): PermissionOutcome {
  switch (state) {
    case 'granted':
    case 'limited':
      return { ok: true, state };
    case 'blocked':
      return { ok: false, state, canOpenSettings: true };
    case 'unavailable':
      return { ok: false, state, canOpenSettings: false };
    case 'denied':
    case 'undetermined':
      return { ok: false, state: 'denied', canOpenSettings: false };
  }
}

/** Test and web stand-in: answers from a fixed map, and records requests. */
export function createMemoryPermissions(
  initial: Partial<Record<PermissionKind, PermissionState>>,
  onRequest: PermissionState = 'granted',
) {
  const states = new Map(Object.entries(initial) as [PermissionKind, PermissionState][]);
  const requested: PermissionKind[] = [];
  let settingsOpened = 0;
  const adapter: PermissionsAdapter = {
    check: (k) => Promise.resolve(states.get(k) ?? 'undetermined'),
    request: (k) => {
      requested.push(k);
      const prev = states.get(k);
      const next = prev === 'blocked' || prev === 'unavailable' ? prev : onRequest;
      states.set(k, next);
      return Promise.resolve(next);
    },
    openSettings: () => {
      settingsOpened++;
      return Promise.resolve();
    },
  };
  return { adapter, requested, settingsOpenedCount: () => settingsOpened };
}
