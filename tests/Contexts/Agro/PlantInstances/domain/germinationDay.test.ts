import {
  assertGerminatedNotBeforeSowing,
  assertGerminatedNotInFuture
} from '../../../../../src/Contexts/Agro/PlantInstances/domain/germinationDay.js';
import { CalendarDate } from '../../../../../src/shared/domain/value-objects/index.js';
import { invalidArgumentErrorsOf } from '../../../shared/fixtures/invalidArgumentErrorsOf.js';

const day = (value: string): CalendarDate => CalendarDate.parse(value, 'day');
const AT = new Date('2026-12-06T12:00:00.000Z');

describe('germination day', () => {
  describe('against the sowing day', () => {
    it('refuses a sprout before the sowing on germinatedAt', () => {
      const errors = invalidArgumentErrorsOf(() =>
        assertGerminatedNotBeforeSowing(day('2026-03-09'), day('2026-03-10'))
      );

      expect(Object.keys(errors)).toEqual(['germinatedAt']);
    });

    it('blames the sowing day when the sowing was the field moved', () => {
      const errors = invalidArgumentErrorsOf(() =>
        assertGerminatedNotBeforeSowing(
          day('2026-03-09'),
          day('2026-03-10'),
          'sownAt'
        )
      );

      expect(Object.keys(errors)).toEqual(['sownAt']);
    });

    it('accepts a sprout on the sowing day', () => {
      expect(() =>
        assertGerminatedNotBeforeSowing(day('2026-03-10'), day('2026-03-10'))
      ).not.toThrow();
    });

    it('accepts a crop with no germination day', () => {
      expect(() =>
        assertGerminatedNotBeforeSowing(undefined, day('2026-03-10'))
      ).not.toThrow();
    });
  });

  describe('against today', () => {
    it('accepts a day already started somewhere on Earth', () => {
      expect(() =>
        assertGerminatedNotInFuture(day('2026-12-07'), AT)
      ).not.toThrow();
    });

    it('refuses a day not yet started anywhere on Earth', () => {
      const errors = invalidArgumentErrorsOf(() =>
        assertGerminatedNotInFuture(day('2026-12-08'), AT)
      );

      expect(Object.keys(errors)).toEqual(['germinatedAt']);
    });
  });
});
