import { describe, expect, it } from '@jest/globals';

import {
  addCivilDays,
  civilDayIn,
  civilDaysInclusive,
  toCivilDay
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';

describe('civilDay', () => {
  describe('civilDayIn', () => {
    it('gives the next day in Madrid late in the UTC evening', () => {
      expect(
        civilDayIn(new Date('2026-06-10T22:30:00Z'), 'Europe/Madrid')
      ).toBe('2026-06-11');
    });

    it('gives the previous day in New York early in the UTC morning', () => {
      expect(
        civilDayIn(new Date('2026-06-11T03:00:00Z'), 'America/New_York')
      ).toBe('2026-06-10');
    });

    it('gives the UTC day without a time zone', () => {
      expect(civilDayIn(new Date('2026-06-10T23:30:00Z'))).toBe('2026-06-10');
    });

    it('gives the UTC day for an unknown time zone without failing', () => {
      expect(civilDayIn(new Date('2026-06-10T23:30:00Z'), 'Not/AZone')).toBe(
        '2026-06-10'
      );
    });
  });

  describe('toCivilDay', () => {
    it('returns the UTC calendar day of an instant', () => {
      expect(toCivilDay(new Date('2026-11-20T23:59:59.999Z'))).toBe(
        '2026-11-20'
      );
      expect(toCivilDay(new Date('2026-11-21T00:00:00.000Z'))).toBe(
        '2026-11-21'
      );
    });
  });

  describe('addCivilDays', () => {
    it.each([
      ['2026-11-30', 1, '2026-12-01'],
      ['2026-12-01', -1, '2026-11-30'],
      ['2026-12-31', 1, '2027-01-01'],
      ['2027-01-01', -1, '2026-12-31'],
      ['2028-02-28', 1, '2028-02-29'],
      ['2028-02-29', 1, '2028-03-01'],
      ['2028-03-01', -1, '2028-02-29'],
      ['2027-02-28', 1, '2027-03-01'],
      ['2026-11-20', -364, '2025-11-21'],
      ['2026-11-20', 0, '2026-11-20']
    ])('moves %s by %i days to %s', (day, delta, expected) => {
      expect(addCivilDays(day, delta)).toBe(expected);
    });
  });

  describe('civilDaysInclusive', () => {
    it('counts five years ending on 20 November 2026 as 1,826 days', () => {
      expect(civilDaysInclusive('2021-11-21', '2026-11-20')).toBe(1_826);
    });

    it('counts a single day as one', () => {
      expect(civilDaysInclusive('2026-11-20', '2026-11-20')).toBe(1);
    });

    it('counts a year that includes 29 February as 366 days', () => {
      expect(civilDaysInclusive('2028-01-01', '2028-12-31')).toBe(366);
    });
  });
});
