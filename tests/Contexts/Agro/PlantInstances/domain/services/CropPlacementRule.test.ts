import { BED_TYPES } from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { placementRuleFor } from '../../../../../../src/Contexts/Agro/PlantInstances/domain/services/CropPlacementRule.js';

describe('placementRuleFor', () => {
  const otherBedTypes = BED_TYPES.filter((bedType) => bedType !== 'seedbed');

  it('keeps one crop per position in a seedbed', () => {
    expect(placementRuleFor('seedbed')).toBe('onePerPosition');
  });

  it.each(otherBedTypes)('applies plant spacing in a %s bed', (bedType) => {
    expect(placementRuleFor(bedType)).toBe('spacing');
  });

  it('applies plant spacing in a bed with no type', () => {
    expect(placementRuleFor(undefined)).toBe('spacing');
  });
});
