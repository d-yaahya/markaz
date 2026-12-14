/** Fixture factories: a default record, a sequence for unique values, and overrides per test. */

export interface Factory<T> {
  build: (overrides?: Partial<T>) => T;
  buildMany: (count: number, overrides?: Partial<T> | ((i: number) => Partial<T>)) => T[];
  /** Start sequences again, for example in beforeEach. */
  reset: () => void;
}

export function defineFactory<T extends object>(defaults: (seq: number) => T): Factory<T> {
  let seq = 0;
  const build = (overrides: Partial<T> = {}): T => ({ ...defaults(++seq), ...overrides });
  return {
    build,
    buildMany: (count, overrides) =>
      Array.from({ length: count }, (_, i) =>
        build(typeof overrides === 'function' ? overrides(i) : overrides),
      ),
    reset: () => {
      seq = 0;
    },
  };
}
