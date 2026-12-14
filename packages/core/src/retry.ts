/** Retry with exponential backoff and jitter. Only retryable errors are retried by default. */
import { AppError, toAppError } from './errors.ts';
import { sleep } from './utils.ts';

export interface RetryOptions {
  retries?: number | undefined;
  minDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
  factor?: number | undefined;
  jitter?: boolean | undefined;
  signal?: AbortSignal | undefined;
  shouldRetry?: ((error: unknown, attempt: number) => boolean) | undefined;
  onRetry?: ((error: unknown, attempt: number, delayMs: number) => void) | undefined;
  /** For tests. */
  random?: (() => number) | undefined;
  sleep?: ((ms: number, signal?: AbortSignal) => Promise<void>) | undefined;
}

export function backoffDelay(attempt: number, options: RetryOptions = {}): number {
  const min = options.minDelayMs ?? 200;
  const max = options.maxDelayMs ?? 5000;
  const base = Math.min(max, min * (options.factor ?? 2) ** (attempt - 1));
  return options.jitter === false
    ? base
    : Math.round(base / 2 + (options.random ?? Math.random)() * (base / 2));
}

export async function retry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const retries = options.retries ?? 3;
  const shouldRetry = options.shouldRetry ?? ((e: unknown) => toAppError(e).retryable);
  const wait = options.sleep ?? sleep;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt > retries || options.signal?.aborted || !shouldRetry(error, attempt)) throw error;
      const hinted = error instanceof AppError && error.retryAfter ? error.retryAfter * 1000 : undefined;
      const delay = hinted ?? backoffDelay(attempt, options);
      options.onRetry?.(error, attempt, delay);
      await wait(delay, options.signal);
    }
  }
}

/** Rejects with AppError('timeout') if the promise doesn't settle in time. */
export async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new AppError('timeout'));
    }, ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
