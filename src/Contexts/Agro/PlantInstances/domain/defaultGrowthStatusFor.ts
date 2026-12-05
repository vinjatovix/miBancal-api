import type { BedType } from '../../Beds/domain/valueObjects/BedType.js';
import { CropGrowthStatus } from './entities/types/index.js';
import type { BoughtSeedling } from './value-objects/index.js';

export const defaultGrowthStatusFor = (
  bedType: BedType | undefined,
  boughtSeedling?: BoughtSeedling
): CropGrowthStatus => {
  if (boughtSeedling !== undefined) return CropGrowthStatus.PLANTED;

  return bedType === 'seedbed'
    ? CropGrowthStatus.SEEDED
    : CropGrowthStatus.PLANTED;
};
