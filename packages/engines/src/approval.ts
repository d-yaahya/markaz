/** Multi-step approvals: sequential steps, each needing any one, all, or a quorum of approvers with a role. */

export interface ApprovalStep {
  id: string;
  role: string;
  label: { ar: string; en: string };
  mode: 'any' | 'all' | { quorum: number };
  /** Number of eligible approvers, needed for `all`. */
  approvers?: number | undefined;
  slaHours?: number | undefined;
}

export type Decision = 'approve' | 'reject' | 'return';

export interface DecisionRecord {
  stepId: string;
  actorId: string;
  decision: Decision;
  comment?: string | undefined;
  at: string;
}

export interface ApprovalState {
  status: 'pending' | 'approved' | 'rejected' | 'returned';
  stepIndex: number;
  decisions: DecisionRecord[];
}

export function startApproval(): ApprovalState {
  return { status: 'pending', stepIndex: 0, decisions: [] };
}

export function currentStep(steps: readonly ApprovalStep[], state: ApprovalState): ApprovalStep | undefined {
  return state.status === 'pending' ? steps[state.stepIndex] : undefined;
}

function needed(step: ApprovalStep): number {
  if (step.mode === 'any') return 1;
  if (step.mode === 'all') return step.approvers ?? 1;
  return step.mode.quorum;
}

export interface DecideInput {
  actorId: string;
  actorRoles: readonly string[];
  decision: Decision;
  comment?: string | undefined;
  at?: Date | undefined;
}

/** Applies one decision. Throws if the actor can't decide on the current step or already did. */
export function decide(
  steps: readonly ApprovalStep[],
  state: ApprovalState,
  input: DecideInput,
): ApprovalState {
  const step = currentStep(steps, state);
  if (!step) throw new Error('Approval is not pending');
  if (!input.actorRoles.includes(step.role)) throw new Error(`Requires role "${step.role}"`);
  if (state.decisions.some((d) => d.stepId === step.id && d.actorId === input.actorId))
    throw new Error('Already decided on this step');
  if (input.decision !== 'approve' && !input.comment?.trim())
    throw new Error('A comment is required to reject or return');

  const record: DecisionRecord = {
    stepId: step.id,
    actorId: input.actorId,
    decision: input.decision,
    ...(input.comment ? { comment: input.comment } : {}),
    at: (input.at ?? new Date()).toISOString(),
  };
  const decisions = [...state.decisions, record];
  if (input.decision === 'reject') return { status: 'rejected', stepIndex: state.stepIndex, decisions };
  if (input.decision === 'return') return { status: 'returned', stepIndex: state.stepIndex, decisions };

  const approvals = decisions.filter((d) => d.stepId === step.id && d.decision === 'approve').length;
  if (approvals < needed(step)) return { ...state, decisions };
  const next = state.stepIndex + 1;
  return next >= steps.length
    ? { status: 'approved', stepIndex: state.stepIndex, decisions }
    : { status: 'pending', stepIndex: next, decisions };
}
