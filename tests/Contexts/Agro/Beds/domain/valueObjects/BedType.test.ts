import {
  assertBedType,
  BED_TYPES
} from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

describe('BedType', () => {
  it('should hold exactly in_ground, raised_bed, container and seedbed in that order', () => {
    expect(BED_TYPES).toEqual([
      'in_ground',
      'raised_bed',
      'container',
      'seedbed'
    ]);
  });

  it.each(BED_TYPES)('should accept %s', (bedType) => {
    expect(assertBedType(bedType)).toBe(bedType);
  });

  it.each(['Raised_Bed', 'raised-bed', ''])(
    'should reject "%s" naming the bedType field',
    (value) => {
      const errors = invalidArgumentErrorsOf(() => assertBedType(value));

      expect(Object.keys(errors)).toEqual(['bedType']);
    }
  );
});
