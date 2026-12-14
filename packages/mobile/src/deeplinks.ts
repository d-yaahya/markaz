/**
 * Deep links and universal/app links. One route table (from @markaz/core `route`) serves the web
 * and the apps, so a link shared from the site opens the same screen in the app.
 */
import type { Query, Route } from '@markaz/core';

export interface DeepLinkConfig<R extends Record<string, Route<string>>> {
  /** Custom schemes, without "://", for example ["myapp"]. */
  schemes: readonly string[];
  /** Hosts whose https links open the app (universal links / Android app links). */
  hosts: readonly string[];
  routes: R;
}

export interface ResolvedLink<R> {
  name: keyof R & string;
  params: Record<string, string>;
  query: Record<string, string>;
}

export function createDeepLinks<R extends Record<string, Route<string>>>(config: DeepLinkConfig<R>) {
  const primaryHost = config.hosts[0];
  return {
    /** Turn an incoming URL into a screen and its parameters, or null when it is not ours. */
    resolve(url: string): ResolvedLink<R> | null {
      let u: URL;
      try {
        u = new URL(url);
      } catch {
        return null;
      }
      const scheme = u.protocol.slice(0, -1);
      let path: string;
      if (config.schemes.includes(scheme)) {
        // myapp://tickets/12 parses "tickets" as the host; myapp:///tickets/12 does not.
        path = `/${u.host}${u.pathname}`.replace(/\/+/g, '/');
      } else if (scheme === 'https' && config.hosts.includes(u.host)) {
        path = u.pathname;
      } else return null;
      const query = Object.fromEntries(u.searchParams);
      for (const [name, r] of Object.entries(config.routes)) {
        const params = r.match(path);
        if (params) return { name, params, query };
      }
      return null;
    },
    /** A shareable https link (opens the app when installed, the website otherwise). */
    link(name: keyof R & string, params: Record<string, string | number> = {}, query?: Query): string {
      if (!primaryHost) throw new Error('createDeepLinks: at least one host is needed to build https links');
      const r = config.routes[name];
      if (!r) throw new Error(`Unknown route "${name}"`);
      return `https://${primaryHost}${(r.path as (p: object, q?: Query) => string)(params, query)}`;
    },
  };
}

/** Contents of /.well-known/apple-app-site-association for iOS universal links. */
export function appleAppSiteAssociation(appIds: readonly string[], paths: readonly string[] = ['*']) {
  return {
    applinks: {
      details: [{ appIDs: [...appIds], components: paths.map((p) => ({ '/': p })) }],
    },
    webcredentials: { apps: [...appIds] },
  };
}

/** Contents of /.well-known/assetlinks.json for Android app links. */
export function androidAssetLinks(packageName: string, sha256Fingerprints: readonly string[]) {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls', 'delegate_permission/common.get_login_creds'],
      target: {
        namespace: 'android_app',
        package_name: packageName,
        sha256_cert_fingerprints: [...sha256Fingerprints],
      },
    },
  ];
}
