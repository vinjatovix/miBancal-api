import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { SharedBeds } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';

export type ListedBeds = {
  readonly ownBedIds: readonly string[];
  readonly sharedBeds: readonly SharedBeds[];
};

/** Splits the beds that the user can open into their own and those of each other owner. */
export const openListedBeds = async (
  gardenAccess: GardenAccess,
  bedIds: readonly string[],
  userId: string
): Promise<ListedBeds> => {
  const opened = await gardenAccess.openBeds(bedIds, userId);
  const sharedBedIds = new Map<string, string[]>();
  for (const { record, ownerId, permission } of opened) {
    if (permission === 'editor') {
      sharedBedIds.set(ownerId, [
        ...(sharedBedIds.get(ownerId) ?? []),
        record.id
      ]);
    }
  }

  return {
    ownBedIds: opened
      .filter(({ permission }) => permission === 'owner')
      .map(({ record }) => record.id),
    sharedBeds: [...sharedBedIds].map(([ownerId, ids]) => ({
      ownerId,
      bedIds: ids
    }))
  };
};
