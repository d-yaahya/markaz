/**
 * AI gateway: one provider-agnostic interface, versioned prompts, redaction
 * before anything leaves the system, usage accounting and an evaluation harness.
 */
import { retry, withTimeout } from '@markaz/core';

export interface AiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AiRequest {
  model: string;
  messages: AiMessage[];
  maxTokens?: number | undefined;
  temperature?: number | undefined;
}

export interface AiResponse {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
  model: string;
}

/** Implement once per vendor (or self-hosted model) behind this interface. */
export interface AiProvider {
  id: string;
  complete: (req: AiRequest, signal?: AbortSignal) => Promise<AiResponse>;
}

export interface Prompt {
  id: string;
  version: number;
  system: string;
  /** User message template with `{param}` placeholders. */
  template: string;
  model?: string | undefined;
}

export function renderPrompt(p: Prompt, params: Record<string, string>): AiMessage[] {
  const user = p.template.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = params[k];
    if (v === undefined) throw new Error(`Missing prompt param "${k}"`);
    return v;
  });
  return [
    { role: 'system', content: p.system },
    { role: 'user', content: user },
  ];
}

export interface GatewayOptions {
  provider: AiProvider;
  defaultModel: string;
  /** Applied to every message before sending, e.g. to strip IDs and phone numbers. */
  redact?: ((text: string) => string) | undefined;
  timeoutMs?: number | undefined;
  retries?: number | undefined;
  onUsage?:
    | ((u: {
        promptId: string;
        promptVersion: number;
        model: string;
        inputTokens: number;
        outputTokens: number;
      }) => void)
    | undefined;
}

export function createAiGateway(o: GatewayOptions) {
  return {
    run: async (prompt: Prompt, params: Record<string, string>): Promise<AiResponse> => {
      const messages = renderPrompt(prompt, params).map((m) => ({
        ...m,
        content: o.redact ? o.redact(m.content) : m.content,
      }));
      const model = prompt.model ?? o.defaultModel;
      const res = await retry(
        () => withTimeout(o.provider.complete({ model, messages }), o.timeoutMs ?? 60000),
        { retries: o.retries ?? 1 },
      );
      o.onUsage?.({ promptId: prompt.id, promptVersion: prompt.version, model: res.model, ...res.usage });
      return res;
    },
  };
}

/** Redacts Saudi mobile numbers, national IDs and emails from text. */
export function redactPersonalText(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]')
    .replace(/(?:\+?966|0)?5\d{8}\b/g, '[phone]')
    .replace(/\b[12]\d{9}\b/g, '[id]');
}

export interface EvalCase {
  id: string;
  params: Record<string, string>;
  expected?: string | undefined;
}

export type Scorer = (output: string, c: EvalCase) => number;

export const scorers = {
  exact: ((out, c) => (out.trim() === c.expected?.trim() ? 1 : 0)) as Scorer,
  contains: ((out, c) => (c.expected && out.includes(c.expected) ? 1 : 0)) as Scorer,
  maxLength:
    (n: number): Scorer =>
    (out) =>
      Array.from(out).length <= n ? 1 : 0,
};

export interface EvalReport {
  promptId: string;
  promptVersion: number;
  cases: { id: string; output: string; scores: Record<string, number> }[];
  averages: Record<string, number>;
}

/** Runs every case through the prompt and scores it, to compare prompt versions before shipping. */
export async function runEval(
  run: (p: Prompt, params: Record<string, string>) => Promise<{ text: string }>,
  prompt: Prompt,
  cases: readonly EvalCase[],
  s: Record<string, Scorer>,
): Promise<EvalReport> {
  const results: EvalReport['cases'] = [];
  for (const c of cases) {
    const output = (await run(prompt, c.params)).text;
    results.push({
      id: c.id,
      output,
      scores: Object.fromEntries(Object.entries(s).map(([k, fn]) => [k, fn(output, c)])),
    });
  }
  const averages = Object.fromEntries(
    Object.keys(s).map((k) => [
      k,
      results.length ? results.reduce((sum, r) => sum + (r.scores[k] ?? 0), 0) / results.length : 0,
    ]),
  );
  return { promptId: prompt.id, promptVersion: prompt.version, cases: results, averages };
}
