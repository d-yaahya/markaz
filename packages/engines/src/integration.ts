/** Integration with external systems: connectors behind one interface, and declarative field mapping. */

export interface Connector<In, Out> {
  id: string;
  /** Pulls records changed since a cursor. */
  pull?: ((since: string | null) => Promise<{ records: In[]; cursor: string }>) | undefined;
  /** Pushes one record; returns the external id. */
  push?: ((record: Out) => Promise<string>) | undefined;
  health?: (() => Promise<boolean>) | undefined;
}

export type Mapping = Record<string, string | ((source: Record<string, unknown>) => unknown)>;

/** Maps an external record to an internal shape: `target: 'source.path'` or a function. */
export function mapRecord(source: Record<string, unknown>, mapping: Mapping): Record<string, unknown> {
  const get = (path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (v, k) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[k] : undefined),
        source,
      );
  return Object.fromEntries(
    Object.entries(mapping).map(([target, from]) => [
      target,
      typeof from === 'function' ? from(source) : get(from),
    ]),
  );
}
