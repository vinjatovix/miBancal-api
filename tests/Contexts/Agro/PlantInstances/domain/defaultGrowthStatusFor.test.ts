import { BED_TYPES } from '../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { defaultGrowthStatusFor } from '../../../../../src/Contexts/Agro/PlantInstances/domain/defaultGrowthStatusFor.js';
import { CropGrowthStatus } from '../../../../../src/Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { PlantInstanceMother } from './mothers/PlantInstanceMother.js';

describe('defaultGrowthStatusFor', () => {
  const otherBedTypes = BED_TYPES.filter((bedType) => bedType !== 'seedbed');

  it('starts a crop in a seedbed as seeded', () => {
    expect(defaultGrowthStatusFor('seedbed')).toBe(CropGrowthStatus.SEEDED);
  });

  it.each(otherBedTypes)('starts a crop in a %s bed as planted', (bedType) => {
    expect(defaultGrowthStatusFor(bedType)).toBe(CropGrowthStatus.PLANTED);
  });

  it('starts a crop in a bed with no type as planted', () => {
    expect(defaultGrowthStatusFor(undefined)).toBe(CropGrowthStatus.PLANTED);
  });

  describe('a bought seedling', () => {
    const seedling = PlantInstanceMother.seedlingRecord('2026-05-10');

    it.each([...BED_TYPES, undefined])(
      'starts as planted in a %s bed',
      (bedType) => {
        expect(defaultGrowthStatusFor(bedType, seedling)).toBe(
          CropGrowthStatus.PLANTED
        );
      }
    );
  });
});
