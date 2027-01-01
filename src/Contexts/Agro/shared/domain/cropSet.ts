import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { PlantInstanceId } from '../../PlantInstances/domain/PlantInstanceId.js';

export const MAX_CROP_SET = 1000;

export const CROP_SET_FIELD = 'plantInstanceIds';

export const rejectCropSet = (rule: string): never => {
  throw new InvalidArgumentException(`${CROP_SET_FIELD} ${rule}`, {
    [CROP_SET_FIELD]: rule
  });
};

export const indexesWhere = <T>(
  items: readonly T[],
  matches: (item: T) => boolean
): number[] => items.flatMap((item, index) => (matches(item) ? [index] : []));

export const keyedByIndex = (
  indexes: readonly number[],
  rule: string
): Record<string, string> =>
  Object.fromEntries(
    indexes.map((index) => [`${CROP_SET_FIELD}.${index}`, rule])
  );

export const idsAt = (
  ids: readonly string[],
  indexes: readonly number[]
): string => indexes.map((index) => ids[index]).join(', ');

const repeatedIndexes = (ids: readonly string[]): number[] => {
  const seen = new Set<string>();

  return indexesWhere(ids, (id) => {
    if (seen.has(id)) return true;
    seen.add(id);
    return false;
  });
};

const assertSetSize = (ids: readonly PlantInstanceId[]): void => {
  if (ids.length === 0) rejectCropSet('must hold at least one crop');
  if (ids.length > MAX_CROP_SET) {
    rejectCropSet(`must hold at most ${MAX_CROP_SET} crops`);
  }
};

const assertNoRepeat = (ids: readonly PlantInstanceId[]): void => {
  const repeats = repeatedIndexes(ids);
  if (repeats.length === 0) return;

  throw new InvalidArgumentException(
    `Crops are repeated: ${idsAt(ids, repeats)}`,
    keyedByIndex(repeats, 'is repeated')
  );
};

export const assertValidCropSet = (ids: readonly PlantInstanceId[]): void => {
  assertSetSize(ids);
  assertNoRepeat(ids);
};
