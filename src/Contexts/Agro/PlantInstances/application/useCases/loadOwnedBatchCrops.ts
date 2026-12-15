import {
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';

export type BatchItemRef = { id: string; version: number };

export type LoadOwnedBatchCropsParams = {
  items: ReadonlyArray<BatchItemRef>;
  userId: string;
  plantInstanceRepository: PlantInstanceRepository;
};

export type OwnedBatchCrops = {
  foundCrops: PlantInstance[];
  cropsMap: Map<PlantInstanceId, PlantInstance>;
};

export async function loadOwnedBatchCrops({
  items,
  userId,
  plantInstanceRepository
}: LoadOwnedBatchCropsParams): Promise<OwnedBatchCrops> {
  const requestedIds = items.map((it) => createPlantInstanceId(it.id));
  if (new Set(requestedIds).size !== items.length) {
    throw new InvalidArgumentException('Batch items must have unique ids');
  }

  const foundCrops = await plantInstanceRepository.findOwnedActiveByIds(
    requestedIds,
    userId
  );

  const cropsMap = new Map(foundCrops.map((c) => [c.id, c]));
  const missingId = requestedIds.find((id) => !cropsMap.has(id));
  if (missingId !== undefined) {
    throw new DomainNotFoundException(`PlantInstance not found: ${missingId}`);
  }

  return { foundCrops, cropsMap };
}
