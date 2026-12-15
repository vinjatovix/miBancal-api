import type { BedType } from '../../Beds/domain/valueObjects/BedType.js';
import { defaultGrowthStatusFor } from './defaultGrowthStatusFor.js';
import { CropGrowthStatus } from './entities/types/index.js';

export const growthStatusAfterTransplant = (
  current: CropGrowthStatus,
  targetBedType: BedType | undefined
): CropGrowthStatus =>
  current === CropGrowthStatus.SEEDED
    ? defaultGrowthStatusFor(targetBedType)
    : current;
