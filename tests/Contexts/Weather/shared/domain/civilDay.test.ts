import { describe, expect, it } from '@jest/globals';

import {
  addCivilDays,
  civilDaysInclusive,
  toCivilDay
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';

describe('civilDay', () => {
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
