import { InvalidArgumentException } from '../../../../src/Contexts/shared/domain/errors/index.js';
import { CalendarDate } from '../../../../src/shared/domain/value-objects/CalendarDate.js';
import { invalidArgumentErrorsOf } from '../../../Contexts/shared/fixtures/invalidArgumentErrorsOf.js';

describe('CalendarDate', () => {
  describe('parse', () => {
    it.each(['2026-03-01', '2028-02-29'])('accepts the real day %s', (day) => {
      expect(CalendarDate.parse(day, 'sownAt').toString()).toBe(day);
    });

    it.each([
      '2026-02-30',
      '2027-02-29',
      '2026-3-1',
      '2026-03-01T08:00:00Z',
      '',
      '2026-13-01'
    ])('refuses %p as a calendar day', (value) => {
      expect(() => CalendarDate.parse(value, 'sownAt')).toThrow(
        InvalidArgumentException
      );
    });

    it.each(['sownAt', 'items.3.sownAt'])(
      'names only the field %s in the error',
      (field) => {
        const errors = invalidArgumentErrorsOf(() =>
          CalendarDate.parse('2026-02-30', field)
        );

        expect(Object.keys(errors)).toEqual([field]);
      }
    );
  });

  describe('equals', () => {
    it('is true for the same day', () => {
      const day = CalendarDate.parse('2026-03-01', 'sownAt');

      expect(day.equals(CalendarDate.parse('2026-03-01', 'other'))).toBe(true);
    });

    it('is false for a different day', () => {
      const day = CalendarDate.parse('2026-03-01', 'sownAt');

      expect(day.equals(CalendarDate.parse('2026-03-02', 'sownAt'))).toBe(
        false
      );
    });
  });

  describe('isBefore', () => {
    it.each([
      ['2026-03-01', '2026-03-02'],
      ['2026-02-28', '2026-03-01'],
      ['2025-12-31', '2026-01-01']
    ])('%s is before %s', (earlier, later) => {
      expect(
        CalendarDate.parse(earlier, 'a').isBefore(
          CalendarDate.parse(later, 'b')
        )
      ).toBe(true);
    });

    it('is false for the same day', () => {
      const day = CalendarDate.parse('2026-03-01', 'sownAt');

      expect(day.isBefore(CalendarDate.parse('2026-03-01', 'sownAt'))).toBe(
        false
      );
    });

    it('is false for a later day', () => {
      expect(
        CalendarDate.parse('2026-01-01', 'a').isBefore(
          CalendarDate.parse('2025-12-31', 'b')
        )
      ).toBe(false);
    });
  });
});
