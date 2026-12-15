import {
  assertBedEnvironment,
  BED_ENVIRONMENTS
} from '../../../../../../src/Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

describe('BedEnvironment', () => {
  it('should hold exactly outdoor, greenhouse and indoor in that order', () => {
    expect(BED_ENVIRONMENTS).toEqual(['outdoor', 'greenhouse', 'indoor']);
  });

  it.each(BED_ENVIRONMENTS)('should accept %s', (environment) => {
    expect(assertBedEnvironment(environment)).toBe(environment);
  });

  it.each(['polytunnel', 'Greenhouse', ' outdoor', ''])(
    'should reject "%s" naming the environment field',
    (value) => {
      const errors = invalidArgumentErrorsOf(() => assertBedEnvironment(value));

      expect(Object.keys(errors)).toEqual(['environment']);
    }
  );
});
