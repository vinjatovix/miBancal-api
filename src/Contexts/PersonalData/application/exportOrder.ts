export type SortKeys = readonly string[];

export const instant = (date: Date): string => date.toISOString();

const compareText = (left: string, right: string): number => {
  if (left === right) return 0;
  return left < right ? -1 : 1;
};

const compareKeys = (left: SortKeys, right: SortKeys): number =>
  left.reduce(
    (order, key, index) => order || compareText(key, right[index] ?? ''),
    0
  );

export const sortedBy = <T>(
  entries: readonly T[],
  keysOf: (entry: T) => SortKeys
): T[] =>
  [...entries].sort((left, right) => compareKeys(keysOf(left), keysOf(right)));
