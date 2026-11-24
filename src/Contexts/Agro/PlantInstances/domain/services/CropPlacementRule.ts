import type { BedType } from '../../../Beds/domain/valueObjects/BedType.js';

export type CropPlacementRule = 'spacing' | 'onePerPosition';

export const placementRuleFor = (
  bedType: BedType | undefined
): CropPlacementRule => (bedType === 'seedbed' ? 'onePerPosition' : 'spacing');
