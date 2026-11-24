import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../domain/PlantInstanceId.js';
import type { BatchItemRef } from './loadOwnedBatchCrops.js';

export function assertBatchVersions(
  items: ReadonlyArray<BatchItemRef>,
  cropsMap: ReadonlyMap<PlantInstanceId, PlantInstance>
): void {
  for (const item of items) {
    const crop = cropsMap.get(createPlantInstanceId(item.id));
    if (crop !== undefined) {
      ensureVersion(crop.version, [item.version], 'PlantInstance', item.id);
    }
  }
}
