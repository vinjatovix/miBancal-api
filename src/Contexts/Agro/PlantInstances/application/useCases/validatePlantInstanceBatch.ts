import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { PlantInstanceId } from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import { assertBatchVersions } from './assertBatchVersions.js';
import { loadOwnedBatchCrops } from './loadOwnedBatchCrops.js';

export type ValidateBatchParams = {
  items: ReadonlyArray<{ id: string; version: number }>;
  userId: string;
  plantInstanceRepository: PlantInstanceRepository;
  bedRepository: BedRepository;
};

export type ValidatedBatchResult = {
  bed: Bed;
  foundCrops: PlantInstance[];
  cropsMap: Map<PlantInstanceId, PlantInstance>;
};

export async function validatePlantInstanceBatch({
  items,
  userId,
  plantInstanceRepository,
  bedRepository
}: ValidateBatchParams): Promise<ValidatedBatchResult> {
  const { foundCrops, cropsMap } = await loadOwnedBatchCrops({
    items,
    userId,
    plantInstanceRepository
  });

  const bedIds = new Set(foundCrops.map((c) => c.bedId));
  if (bedIds.size !== 1) {
    throw new InvalidArgumentException(
      'All items in batch must belong to the same bed'
    );
  }

  const bedId = foundCrops[0]!.bedId;
  const bed = ensureFound(
    await bedRepository.findOwnedActiveById(bedId, userId),
    'Bed',
    bedId
  );

  assertBatchVersions(items, cropsMap);

  return {
    bed,
    foundCrops,
    cropsMap
  };
}
