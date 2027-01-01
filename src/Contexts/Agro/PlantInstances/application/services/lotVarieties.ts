import type { SeedLotId } from '../../../SeedLots/domain/SeedLotId.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { SeedLotLookup } from '../queries/SeedLotLookup.js';

/** The variety that the seed lot gives to each crop that names none itself. */
export const loadLotVarieties = async (
  seedLotLookup: SeedLotLookup,
  crops: readonly PlantInstance[],
  ownerId: string
): Promise<(crop: PlantInstance) => string | undefined> => {
  const lotIds = new Set<SeedLotId>(
    crops.flatMap(({ variety, seedLotId }) =>
      variety === undefined && seedLotId !== undefined ? [seedLotId] : []
    )
  );
  const varieties = await seedLotLookup.findVarietiesOwnedByIds(
    [...lotIds],
    ownerId
  );

  return ({ seedLotId }) =>
    seedLotId === undefined ? undefined : varieties.get(seedLotId);
};
