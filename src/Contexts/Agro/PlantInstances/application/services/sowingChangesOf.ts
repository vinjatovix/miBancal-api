import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  type CropSowing,
  type CropSowingChange,
  isSameSowing
} from '../../domain/entities/types/index.js';

export type CropAfterAction = {
  readonly crop: PlantInstance;
  readonly sowingBefore?: CropSowing | undefined;
};

export const sowingChangesOf = (
  crops: readonly CropAfterAction[]
): CropSowingChange[] =>
  crops
    .map(({ crop, sowingBefore }) => ({
      cropId: crop.id,
      plantId: crop.plantId,
      before: sowingBefore,
      after: crop.sowing
    }))
    .filter(({ before, after }) => !isSameSowing(before, after));
