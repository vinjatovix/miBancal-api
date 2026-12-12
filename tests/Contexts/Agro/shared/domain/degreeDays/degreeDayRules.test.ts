import {
  BASE_TEMPERATURE_RANGE,
  checkBaseTemperature,
  checkUpperCutoff,
  UPPER_CUTOFF_MAX
} from '../../../../../../src/Contexts/Agro/shared/domain/degreeDays/index.js';
import { rejectedFields } from '../rejectedFields.js';

describe('degree day rules', () => {
  describe('checkBaseTemperature', () => {
    it.each([BASE_TEMPERATURE_RANGE.min, 0, BASE_TEMPERATURE_RANGE.max])(
      'accepts %d',
      (value) => {
        expect(
          rejectedFields((reject) => checkBaseTemperature(value, reject))
        ).toEqual([]);
      }
    );

    it.each([-5.1, 35.1, Number.NaN, Number.POSITIVE_INFINITY])(
      'refuses %d naming the base temperature',
      (value) => {
        expect(
          rejectedFields((reject) => checkBaseTemperature(value, reject))
        ).toEqual(['baseTemperature']);
      }
    );
  });

  describe('checkUpperCutoff', () => {
    it('accepts the highest cut-off', () => {
      expect(
        rejectedFields((reject) =>
          checkUpperCutoff(UPPER_CUTOFF_MAX, 10, reject)
        )
      ).toEqual([]);
    });

    it.each([10, 9, 50.1, Number.NaN])(
      'refuses %d for a base of 10 naming the cut-off',
      (value) => {
        expect(
          rejectedFields((reject) => checkUpperCutoff(value, 10, reject))
        ).toEqual(['upperCutoff']);
      }
    );
  });
});
