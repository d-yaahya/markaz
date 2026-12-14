/** Structured JSON logging with levels, child loggers and automatic redaction of secrets and personal data. */
import { redact, defaultSensitiveKeys } from '@markaz/auth';

export const levels = { debug: 10, info: 20, warn: 30, error: 40 } as const;
export type Level = keyof typeof levels;

export interface LogRecord {
  time: string;
  level: Level;
  msg: string;
  [key: string]: unknown;
}

export type Transport = (record: LogRecord) => void;

export interface Logger {
  debug: (msg: string, fields?: Record<string, unknown>) => void;
  info: (msg: string, fields?: Record<string, unknown>) => void;
  warn: (msg: string, fields?: Record<string, unknown>) => void;
  error: (msg: string, fields?: Record<string, unknown>) => void;
  child: (bindings: Record<string, unknown>) => Logger;
}

/** One JSON object per line on stdout/stderr, the format log collectors expect. */
export const consoleTransport: Transport = (r) => {
  const line = JSON.stringify(r, (_k, v: unknown) =>
    v instanceof Error ? { name: v.name, message: v.message, stack: v.stack } : v,
  );
  if (levels[r.level] >= levels.warn) console.error(line);
  else console.log(line);
};

export interface LoggerOptions {
  level?: Level | undefined;
  transport?: Transport | undefined;
  base?: Record<string, unknown> | undefined;
  /** Extra keys to redact, on top of passwords, tokens, OTPs and national IDs. */
  redactKeys?: readonly string[] | undefined;
  now?: (() => Date) | undefined;
}

export function createLogger(o: LoggerOptions = {}): Logger {
  const min = levels[o.level ?? 'info'];
  const transport = o.transport ?? consoleTransport;
  const keys = [...defaultSensitiveKeys, 'phone', 'email', ...(o.redactKeys ?? [])];
  const make = (bindings: Record<string, unknown>): Logger => {
    const log =
      (level: Level) =>
      (msg: string, fields: Record<string, unknown> = {}) => {
        if (levels[level] < min) return;
        transport(
          redact({ time: (o.now?.() ?? new Date()).toISOString(), level, msg, ...bindings, ...fields }, keys),
        );
      };
    return {
      debug: log('debug'),
      info: log('info'),
      warn: log('warn'),
      error: log('error'),
      child: (b) => make({ ...bindings, ...b }),
    };
  };
  return make(o.base ?? {});
}

/** Collects records in memory, for tests. */
export function memoryTransport(): Transport & { records: LogRecord[] } {
  const records: LogRecord[] = [];
  const t = ((r: LogRecord) => {
    records.push(r);
  }) as Transport & { records: LogRecord[] };
  t.records = records;
  return t;
}
