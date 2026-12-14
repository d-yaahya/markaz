/** Feature flags with targeting and deterministic percentage rollout. */
import { hash32 } from './utils.ts';

export interface FlagRule {
  /** Value when no rule matches. */
  default: boolean;
  /** Percentage (0–100) of users who get it, stable per user. */
  rollout?: number | undefined;
  orgs?: readonly string[] | undefined;
  users?: readonly string[] | undefined;
  environments?: readonly string[] | undefined;
}

export interface FlagContext {
  userId?: string | undefined;
  orgId?: string | undefined;
  environment?: string | undefined;
}

export function defineFlags<const T extends Record<string, FlagRule>>(flags: T): T {
  return flags;
}

export function isEnabled<T extends Record<string, FlagRule>>(
  flags: T,
  name: keyof T & string,
  ctx: FlagContext = {},
  overrides: Partial<Record<keyof T, boolean>> = {},
): boolean {
  const override = overrides[name];
  if (override !== undefined) return override;
  const rule = flags[name];
  if (!rule) return false;
  if (rule.environments && (!ctx.environment || !rule.environments.includes(ctx.environment))) return false;
  if (ctx.userId && rule.users?.includes(ctx.userId)) return true;
  if (ctx.orgId && rule.orgs?.includes(ctx.orgId)) return true;
  if (rule.rollout !== undefined && ctx.userId) return hash32(`${name}:${ctx.userId}`) % 100 < rule.rollout;
  return rule.default;
}
