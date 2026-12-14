/** Health checks with timeouts: `ok`, `degraded` (a non-critical check failed) or `down`. */

export interface HealthCheck {
  run: () => Promise<void>;
  /** A failing critical check makes the service `down`. Default true. */
  critical?: boolean | undefined;
}

export interface HealthReport {
  status: 'ok' | 'degraded' | 'down';
  checks: Record<string, { status: 'ok' | 'fail'; ms: number; error?: string | undefined }>;
}

export async function runHealthChecks(
  checks: Record<string, HealthCheck>,
  timeoutMs = 3000,
): Promise<HealthReport> {
  const entries = await Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      const start = Date.now();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          check.run(),
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              reject(new Error('timeout'));
            }, timeoutMs);
          }),
        ]);
        return [name, { status: 'ok' as const, ms: Date.now() - start }, check] as const;
      } catch (e) {
        return [
          name,
          {
            status: 'fail' as const,
            ms: Date.now() - start,
            error: e instanceof Error ? e.message : String(e),
          },
          check,
        ] as const;
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  const failed = entries.filter(([, r]) => r.status === 'fail');
  const status = failed.some(([, , c]) => c.critical !== false) ? 'down' : failed.length ? 'degraded' : 'ok';
  return { status, checks: Object.fromEntries(entries.map(([n, r]) => [n, r])) };
}
