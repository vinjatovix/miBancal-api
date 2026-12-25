import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import { ensureSameOwner } from '../../../LocationSharing/application/services/accessGuards.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { PlantInstanceId } from '../../domain/PlantInstanceId.js';
import { assertBatchVersions } from './assertBatchVersions.js';
import { openBatchCrops } from './openBatchCrops.js';

export type ValidateBatchParams = {
  items: ReadonlyArray<{ id: string; version: number }>;
  userId: string;
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
};

export type ValidatedBatchResult = {
  bed: Bed;
  ownerId: string;
  foundCrops: PlantInstance[];
  cropsMap: Map<PlantInstanceId, PlantInstance>;
};

export async function validatePlantInstanceBatch({
  items,
  userId,
  gardenAccess,
  bedRepository
}: ValidateBatchParams): Promise<ValidatedBatchResult> {
  const { openedCrops, cropsMap } = await openBatchCrops({
    items,
    userId,
    gardenAccess
  });
  ensureSameOwner(openedCrops);

  const foundCrops = openedCrops.map(({ record }) => record);

  const bedIds = new Set(foundCrops.map((c) => c.bedId));
  if (bedIds.size !== 1) {
    throw new InvalidArgumentException(
      'All items in batch must belong to the same bed'
    );
  }

  const { bedId, userId: ownerId } = foundCrops[0]!;
  const bed = ensureFound(
    await bedRepository.findOwnedActiveById(bedId, ownerId),
    'Bed',
    bedId
  );

  assertBatchVersions(items, cropsMap);

  return {
    bed,
    ownerId,
    foundCrops,
    cropsMap
  };
}
