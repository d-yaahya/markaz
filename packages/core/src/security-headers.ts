/** Secure-by-default HTTP response headers. */

export interface SecurityHeaderOptions {
  /** Extra or replacement CSP directives, e.g. `{ 'img-src': ["'self'", 'https://tiles.example'] }`. */
  csp?: Record<string, readonly string[]> | undefined;
  hsts?: boolean | undefined;
  /** Allow the camera or location for this origin (field apps). */
  permissions?: Partial<Record<'camera' | 'geolocation' | 'microphone', boolean>> | undefined;
}

export const defaultCsp: Record<string, readonly string[]> = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'"],
  'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'"],
  'connect-src': ["'self'"],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'frame-ancestors': ["'none'"],
};

export function securityHeaders(options: SecurityHeaderOptions = {}): Record<string, string> {
  const csp = { ...defaultCsp, ...options.csp };
  const perms = { camera: false, geolocation: false, microphone: false, ...options.permissions };
  const headers: Record<string, string> = {
    'Content-Security-Policy': Object.entries(csp)
      .map(([k, v]) => `${k} ${v.join(' ')}`)
      .join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': Object.entries(perms)
      .map(([k, on]) => `${k}=${on ? '(self)' : '()'}`)
      .join(', '),
  };
  if (options.hsts !== false)
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  return headers;
}
