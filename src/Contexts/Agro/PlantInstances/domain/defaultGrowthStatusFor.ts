import type { BedType } from '../../Beds/domain/valueObjects/BedType.js';
import { CropGrowthStatus } from './entities/types/index.js';

export const defaultGrowthStatusFor = (
  bedType: BedType | undefined
): CropGrowthStatus =>
  bedType === 'seedbed' ? CropGrowthStatus.SEEDED : CropGrowthStatus.PLANTED;
