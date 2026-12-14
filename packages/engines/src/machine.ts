/** Finite state machines for statuses: one definition decides which transitions exist and who may make them. */
import { AppError } from '@markaz/core';

export interface StateDef {
  label: { ar: string; en: string };
  /** Visual tone for badges: neutral, info, success, warning, danger. */
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger' | undefined;
  final?: boolean | undefined;
}

export interface TransitionDef<S extends string, C> {
  event: string;
  from: readonly S[] | '*';
  to: S;
  /** Permission the actor needs, checked by the caller's `can` function. */
  permission?: string | undefined;
  guard?: ((ctx: C) => boolean) | undefined;
  label?: { ar: string; en: string } | undefined;
}

export interface MachineDef<S extends string, C> {
  initial: S;
  states: Record<S, StateDef>;
  transitions: readonly TransitionDef<S, C>[];
}

export interface TransitionContext {
  /** Returns whether the actor holds a permission. Omit to skip permission checks. */
  can?: ((permission: string) => boolean) | undefined;
}

export interface Machine<S extends string, C extends TransitionContext> {
  def: MachineDef<S, C>;
  /** Events available from `state` for this context. */
  events: (state: S, ctx?: C) => TransitionDef<S, C>[];
  canFire: (state: S, event: string, ctx?: C) => boolean;
  /** The next state, or throws: `conflict` if the event doesn't apply, `forbidden` if not permitted. */
  transition: (state: S, event: string, ctx?: C) => S;
  isFinal: (state: S) => boolean;
}

export function defineMachine<const S extends string, C extends TransitionContext = TransitionContext>(
  def: MachineDef<S, C>,
): Machine<S, C> {
  for (const t of def.transitions) {
    if (!(t.to in def.states)) throw new Error(`Unknown target state "${t.to}" for event "${t.event}"`);
    if (t.from !== '*')
      for (const f of t.from) if (!(f in def.states)) throw new Error(`Unknown source state "${f}"`);
  }
  const applies = (t: TransitionDef<S, C>, state: S): boolean =>
    !def.states[state].final && (t.from === '*' || t.from.includes(state));
  const allowed = (t: TransitionDef<S, C>, ctx?: C): boolean =>
    (!t.permission || !ctx?.can || ctx.can(t.permission)) &&
    (!t.guard || (ctx !== undefined && t.guard(ctx)));

  return {
    def,
    events: (state, ctx) => def.transitions.filter((t) => applies(t, state) && allowed(t, ctx)),
    canFire: (state, event, ctx) =>
      def.transitions.some((t) => t.event === event && applies(t, state) && allowed(t, ctx)),
    transition: (state, event, ctx) => {
      const candidates = def.transitions.filter((t) => t.event === event && applies(t, state));
      if (candidates.length === 0)
        throw new AppError('conflict', { message: 'errors.invalidTransition', details: { state, event } });
      const t = candidates.find((c) => allowed(c, ctx));
      if (!t) throw new AppError('forbidden', { details: { state, event } });
      return t.to;
    },
    isFinal: (state) => def.states[state].final === true,
  };
}
