import {
  DomainNotFoundException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type {
  GardenAccess,
  Opened
} from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../domain/PlantInstanceId.js';

export type BatchItemRef = { id: string; version: number };

export type OpenBatchCropsParams = {
  items: ReadonlyArray<BatchItemRef>;
  userId: string;
  gardenAccess: GardenAccess;
};

export type OpenedBatchCrops = {
  openedCrops: Opened<PlantInstance>[];
  cropsMap: Map<PlantInstanceId, PlantInstance>;
};

export async function openBatchCrops({
  items,
  userId,
  gardenAccess
}: OpenBatchCropsParams): Promise<OpenedBatchCrops> {
  const requestedIds = items.map((it) => createPlantInstanceId(it.id));
  if (new Set(requestedIds).size !== items.length) {
    throw new InvalidArgumentException('Batch items must have unique ids');
  }

  const openedCrops = await gardenAccess.openCrops(requestedIds, userId);

  const cropsMap = new Map(
    openedCrops.map(({ record }) => [record.id, record])
  );
  const missingId = requestedIds.find((id) => !cropsMap.has(id));
  if (missingId !== undefined) {
    throw new DomainNotFoundException(`PlantInstance not found: ${missingId}`);
  }

  return { openedCrops, cropsMap };
}
