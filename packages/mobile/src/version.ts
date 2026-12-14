/** App version policy: tell the app whether it is current, may update, or must update. */

export type Platform = 'ios' | 'android' | 'web';

export interface Semver {
  major: number;
  minor: number;
  patch: number;
}

export function parseVersion(v: string): Semver | null {
  const m = /^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/.exec(v.trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2] ?? 0), patch: Number(m[3] ?? 0) };
}

/** -1, 0 or 1. Unparseable versions sort first, so they are always asked to update. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return x === y ? 0 : x ? 1 : -1;
  for (const k of ['major', 'minor', 'patch'] as const) {
    if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
  }
  return 0;
}

export interface PlatformPolicy {
  /** Below this the app must update before it can be used. */
  minimum: string;
  /** Newest published version; below it the app may suggest an update. */
  latest: string;
  storeUrl?: string | undefined;
  /** Specific builds to block, for example after a security issue. */
  blocked?: readonly string[] | undefined;
}

export type VersionPolicy = Partial<Record<Platform, PlatformPolicy>>;

export type VersionStatus =
  | { status: 'current' }
  | { status: 'update-available'; latest: string; storeUrl?: string | undefined }
  | {
      status: 'update-required';
      minimum: string;
      storeUrl?: string | undefined;
      reason: 'too-old' | 'blocked';
    };

/** Served by the API (for example at /app/version-policy) so the rule can change without a release. */
export function checkVersion(policy: VersionPolicy, platform: Platform, current: string): VersionStatus {
  const p = policy[platform];
  if (!p) return { status: 'current' };
  const store = p.storeUrl === undefined ? {} : { storeUrl: p.storeUrl };
  if (p.blocked?.some((b) => compareVersions(b, current) === 0))
    return { status: 'update-required', minimum: p.minimum, reason: 'blocked', ...store };
  if (compareVersions(current, p.minimum) < 0)
    return { status: 'update-required', minimum: p.minimum, reason: 'too-old', ...store };
  if (compareVersions(current, p.latest) < 0)
    return { status: 'update-available', latest: p.latest, ...store };
  return { status: 'current' };
}

/** Request headers apps send so the server can apply the same policy (and log versions). */
export function clientHeaders(info: {
  platform: Platform;
  version: string;
  build?: string | undefined;
}): Record<string, string> {
  return {
    'x-app-platform': info.platform,
    'x-app-version': info.version,
    ...(info.build === undefined ? {} : { 'x-app-build': info.build }),
  };
}

/** Server side: read the headers and answer 426 Upgrade Required when the client is too old. */
export function enforceVersion(policy: VersionPolicy, headers: Headers): VersionStatus {
  const platform = headers.get('x-app-platform');
  const version = headers.get('x-app-version');
  if ((platform !== 'ios' && platform !== 'android') || !version) return { status: 'current' };
  return checkVersion(policy, platform, version);
}
