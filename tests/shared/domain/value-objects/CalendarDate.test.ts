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

  describe('of', () => {
    it.each([
      [2026, 3, 1, '2026-03-01'],
      [2028, 2, 29, '2028-02-29'],
      [2026, 12, 31, '2026-12-31']
    ])('builds %i-%i-%i as %s', (year, month, dayOfMonth, expected) => {
      expect(
        CalendarDate.of(year, month, dayOfMonth, 'countFrom').toString()
      ).toBe(expected);
    });

    it.each([
      [2027, 2, 29],
      [2026, 4, 31],
      [2026, 13, 1],
      [2026, 1, 0]
    ])('refuses %i-%i-%i naming the field', (year, month, dayOfMonth) => {
      const errors = invalidArgumentErrorsOf(() =>
        CalendarDate.of(year, month, dayOfMonth, 'countFrom')
      );

      expect(Object.keys(errors)).toEqual(['countFrom']);
    });
  });

  describe('utcDayOf', () => {
    it.each([
      ['2026-12-31T23:30:00.000Z', '2026-12-31'],
      ['2027-01-01T00:30:00.000Z', '2027-01-01']
    ])('takes the UTC day of %s', (instant, expected) => {
      expect(CalendarDate.utcDayOf(new Date(instant)).toString()).toBe(
        expected
      );
    });
  });

  describe('latestDayOnEarth', () => {
    it.each([
      ['2026-12-06T09:59:59.999Z', '2026-12-06'],
      ['2026-12-06T10:00:00.000Z', '2026-12-07']
    ])('at %s the furthest-ahead day in use is %s', (instant, expected) => {
      expect(CalendarDate.latestDayOnEarth(new Date(instant)).toString()).toBe(
        expected
      );
    });
  });

  describe('year and month', () => {
    it('exposes the parts of the day', () => {
      const day = CalendarDate.parse('2026-07-09', 'day');

      expect([day.year, day.month]).toEqual([2026, 7]);
    });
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

  describe('addDays', () => {
    it.each([
      ['2026-01-31', 1, '2026-02-01'],
      ['2026-12-31', 1, '2027-01-01'],
      ['2028-02-28', 1, '2028-02-29'],
      ['2028-02-29', 1, '2028-03-01'],
      ['2027-02-28', 1, '2027-03-01'],
      ['2026-03-01', -1, '2026-02-28'],
      ['2027-01-01', -1, '2026-12-31'],
      ['2026-06-10', 365, '2027-06-10'],
      ['2026-06-10', 0, '2026-06-10']
    ])('moves %s by %i days to %s', (day, days, expected) => {
      expect(CalendarDate.parse(day, 'day').addDays(days).toString()).toBe(
        expected
      );
    });

    it('leaves the original day unchanged', () => {
      const day = CalendarDate.parse('2026-06-10', 'day');

      const later = day.addDays(3);

      expect(day.toString()).toBe('2026-06-10');
      expect(later).not.toBe(day);
    });
  });

  describe('daysUntil', () => {
    it.each([
      ['2026-06-10', '2026-06-30', 20],
      ['2026-12-31', '2027-01-01', 1],
      ['2028-02-28', '2028-03-01', 2],
      ['2026-06-10', '2026-06-10', 0],
      ['2026-06-10', '2026-06-01', -9]
    ])('counts from %s to %s as %i days', (from, to, expected) => {
      expect(
        CalendarDate.parse(from, 'a').daysUntil(CalendarDate.parse(to, 'b'))
      ).toBe(expected);
    });
  });
});
