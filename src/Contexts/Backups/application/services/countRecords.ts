import { RecordCounts } from '../../domain/index.js';
import type { CopiedCollection } from '../ports/index.js';

type Fields = Record<string, unknown>;

/**
 * The API marks locations and beds as deleted, so counting every document would
 * hide a mass deletion. Ending a crop is normal work, so every plant counts.
 */
export const countRecords = (
  collections: readonly CopiedCollection[]
): RecordCounts => {
  const documentsOf = (name: string): CopiedCollection['documents'] =>
    collections.find((collection) => collection.name === name)?.documents ?? [];
  const countWhere = (
    name: string,
    isCounted: (fields: Fields) => boolean
  ): number =>
    documentsOf(name).filter(({ fields }) => isCounted(fields())).length;

  return RecordCounts.fromPrimitives({
    accounts: documentsOf('users').length,
    locations: countWhere('locations', ({ status }) => status !== 'deleted'),
    beds: countWhere('beds', ({ deleted }) => deleted !== true),
    plants: documentsOf('plant_instances').length
  });
};
