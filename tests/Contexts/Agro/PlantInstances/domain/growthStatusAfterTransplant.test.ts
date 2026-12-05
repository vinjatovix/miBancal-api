import type { BedType } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { CropGrowthStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { growthStatusAfterTransplant } from '../../../../../src/Contexts/Agro/PlantInstances/domain/growthStatusAfterTransplant.js';

describe('growthStatusAfterTransplant', () => {
  it.each<[CropGrowthStatus, BedType | undefined, CropGrowthStatus]>([
    [CropGrowthStatus.SEEDED, 'seedbed', CropGrowthStatus.SEEDED],
    [CropGrowthStatus.SEEDED, 'raised_bed', CropGrowthStatus.PLANTED],
    [CropGrowthStatus.SEEDED, 'in_ground', CropGrowthStatus.PLANTED],
    [CropGrowthStatus.SEEDED, undefined, CropGrowthStatus.PLANTED],
    [CropGrowthStatus.PLANTED, 'seedbed', CropGrowthStatus.PLANTED],
    [CropGrowthStatus.PLANTED, 'container', CropGrowthStatus.PLANTED],
    [CropGrowthStatus.GROWING, 'seedbed', CropGrowthStatus.GROWING],
    [CropGrowthStatus.GROWING, undefined, CropGrowthStatus.GROWING]
  ])(
    'a %s crop moved into a %s bed is %s',
    (current, targetBedType, expected) => {
      expect(growthStatusAfterTransplant(current, targetBedType)).toBe(
        expected
      );
    }
  );
});
