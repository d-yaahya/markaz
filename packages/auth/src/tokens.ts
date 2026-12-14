/** Signed access tokens (JWT, wrapping `jose`) and short-lived signed links. */
import { AppError } from '@markaz/core';
import { errors, jwtVerify, SignJWT, type JWTPayload } from 'jose';
import { hmac, timingSafeEqual, toHex } from './crypto.ts';

export interface AccessClaims {
  sub: string;
  /** Active organization. */
  org?: string | undefined;
  sid?: string | undefined;
  [claim: string]: unknown;
}

export interface TokenService {
  sign: (claims: AccessClaims, ttlSeconds?: number) => Promise<string>;
  verify: (token: string) => Promise<AccessClaims & JWTPayload>;
}

export function createTokenService(o: {
  secret: string;
  issuer: string;
  audience: string;
  ttlSeconds?: number;
}): TokenService {
  if (o.secret.length < 32) throw new Error('Token secret must be at least 32 characters.');
  const key = new TextEncoder().encode(o.secret);
  return {
    sign: (claims, ttl = o.ttlSeconds ?? 900) =>
      new SignJWT({ ...claims })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setIssuer(o.issuer)
        .setAudience(o.audience)
        .setExpirationTime(`${String(ttl)}s`)
        .sign(key),
    verify: async (token) => {
      try {
        const { payload } = await jwtVerify(token, key, {
          issuer: o.issuer,
          audience: o.audience,
          algorithms: ['HS256'],
        });
        if (typeof payload.sub !== 'string') throw new AppError('unauthenticated');
        return payload as AccessClaims & JWTPayload;
      } catch (e) {
        if (e instanceof AppError) throw e;
        throw new AppError('unauthenticated', {
          message: e instanceof errors.JWTExpired ? 'errors.sessionExpired' : 'errors.unauthenticated',
          cause: e,
        });
      }
    },
  };
}

/** Appends `exp` and `sig` to a path, e.g. for private file downloads. */
export async function signLink(
  path: string,
  secret: string,
  ttlSeconds: number,
  now: Date = new Date(),
): Promise<string> {
  const exp = Math.floor(now.getTime() / 1000) + ttlSeconds;
  const sep = path.includes('?') ? '&' : '?';
  const unsigned = `${path}${sep}exp=${String(exp)}`;
  return `${unsigned}&sig=${toHex(await hmac('SHA-256', secret, unsigned))}`;
}

export async function verifyLink(link: string, secret: string, now: Date = new Date()): Promise<boolean> {
  const i = link.lastIndexOf('&sig=');
  if (i < 0) return false;
  const unsigned = link.slice(0, i);
  const exp = Number(/[?&]exp=(\d+)/.exec(unsigned)?.[1] ?? 0);
  if (exp * 1000 < now.getTime()) return false;
  return timingSafeEqual(toHex(await hmac('SHA-256', secret, unsigned)), link.slice(i + 5));
}
