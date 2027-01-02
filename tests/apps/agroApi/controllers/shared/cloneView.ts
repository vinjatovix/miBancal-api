/** Deep copy of a read view that keeps its `Date` values. */
export const cloneView = (value: unknown): Record<string, unknown> =>
  structuredClone(value) as Record<string, unknown>;
