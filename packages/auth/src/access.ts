/**
 * Role-based access with fine-grained permissions, policies and an
 * organization hierarchy. Permissions are `resource.action`; roles may use
 * `resource.*` and `*`. Policies add conditions such as "only your own".
 */
import { AppError } from '@markaz/core';

export interface Membership {
  orgId: string;
  roles: readonly string[];
  /** `subtree` also grants the roles in every descendant organization. Default `org`. */
  scope?: 'org' | 'subtree' | undefined;
}

export interface Actor {
  userId: string;
  memberships: readonly Membership[];
  /** Platform operators. Still audited; still subject to policies. */
  isSystemAdmin?: boolean | undefined;
}

export interface RoleDef {
  label: { ar: string; en: string };
  permissions: readonly string[];
  inherits?: readonly string[] | undefined;
}

export interface PolicyInput<R> {
  actor: Actor;
  orgId: string;
  resource: R | undefined;
}

/** Returns true to allow. Runs only after the role check passed. */
export type Policy<R = unknown> = (input: PolicyInput<R>) => boolean;

export interface AccessConfig {
  roles: Record<string, RoleDef>;
  policies?: Record<string, Policy<never>> | undefined;
  /** Ancestors of an organization, nearest first. Needed for `subtree` memberships. */
  ancestors?: ((orgId: string) => readonly string[]) | undefined;
}

export interface CheckOptions<R> {
  orgId: string;
  resource?: R | undefined;
}

export interface Access {
  can: <R>(actor: Actor, permission: string, options: CheckOptions<R>) => boolean;
  /** Throws AppError('forbidden') when not allowed. */
  assert: <R>(actor: Actor, permission: string, options: CheckOptions<R>) => void;
  /** Effective roles of the actor in an organization. */
  rolesIn: (actor: Actor, orgId: string) => string[];
  permissionsIn: (actor: Actor, orgId: string) => string[];
}

export function matchesPermission(granted: string, wanted: string): boolean {
  if (granted === '*' || granted === wanted) return true;
  return granted.endsWith('.*') && wanted.startsWith(granted.slice(0, -1));
}

export function defineRoles<const T extends Record<string, RoleDef>>(roles: T): T {
  return roles;
}

export function createAccess(config: AccessConfig): Access {
  const expand = (role: string, seen = new Set<string>()): string[] => {
    if (seen.has(role)) return [];
    seen.add(role);
    const def = config.roles[role];
    if (!def) return [];
    return [...def.permissions, ...(def.inherits ?? []).flatMap((r) => expand(r, seen))];
  };
  const cache = new Map<string, string[]>();
  const permsOf = (role: string): string[] => {
    let p = cache.get(role);
    if (!p) cache.set(role, (p = expand(role)));
    return p;
  };

  const rolesIn = (actor: Actor, orgId: string): string[] => {
    const chain = [orgId, ...(config.ancestors?.(orgId) ?? [])];
    const roles = new Set<string>();
    for (const m of actor.memberships) {
      const i = chain.indexOf(m.orgId);
      if (i === 0 || (i > 0 && m.scope === 'subtree')) for (const r of m.roles) roles.add(r);
    }
    return [...roles];
  };

  const permissionsIn = (actor: Actor, orgId: string): string[] => [
    ...new Set(rolesIn(actor, orgId).flatMap(permsOf)),
  ];

  const can: Access['can'] = (actor, permission, options) => {
    const granted =
      actor.isSystemAdmin === true ||
      permissionsIn(actor, options.orgId).some((g) => matchesPermission(g, permission));
    if (!granted) return false;
    const policy = config.policies?.[permission] as Policy | undefined;
    return policy ? policy({ actor, orgId: options.orgId, resource: options.resource }) : true;
  };

  return {
    can,
    assert: (actor, permission, options) => {
      if (!can(actor, permission, options)) throw new AppError('forbidden', { details: { permission } });
    },
    rolesIn,
    permissionsIn,
  };
}

/** Helper for "own records" policies. */
export function isOwner(actor: Actor, resource: { created_by?: string | null } | undefined): boolean {
  return resource?.created_by === actor.userId;
}
