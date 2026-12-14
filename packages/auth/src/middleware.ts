/** API middleware for @markaz/core routers: authenticate, then authorize. */
import { AppError, type Context, type Middleware } from '@markaz/core';
import type { Access, Actor } from './access.ts';
import type { TokenService } from './tokens.ts';

export const ACTOR = 'actor';
export const ORG = 'orgId';

export function actorOf(ctx: Context): Actor {
  const actor = ctx.state[ACTOR] as Actor | undefined;
  if (!actor) throw new AppError('unauthenticated');
  return actor;
}

/** Verifies the bearer token and loads the actor (memberships come from your store). */
export function requireAuth(
  tokens: TokenService,
  loadActor: (userId: string) => Promise<Actor | null>,
): Middleware {
  return async (ctx, next) => {
    const header = ctx.request.headers.get('Authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new AppError('unauthenticated');
    const claims = await tokens.verify(token);
    const actor = await loadActor(claims.sub);
    if (!actor) throw new AppError('unauthenticated');
    ctx.state[ACTOR] = actor;
    ctx.state[ORG] = claims.org ?? ctx.request.headers.get('X-Org-Id') ?? undefined;
    return next();
  };
}

/** Checks a permission in the active organization (or one derived from the request). */
export function requirePermission(
  access: Access,
  permission: string,
  orgOf?: (ctx: Context) => string | undefined,
): Middleware {
  return async (ctx, next) => {
    const orgId = orgOf?.(ctx) ?? (ctx.state[ORG] as string | undefined);
    if (!orgId) throw new AppError('forbidden', { message: 'errors.noOrganization' });
    access.assert(actorOf(ctx), permission, { orgId });
    return next();
  };
}
