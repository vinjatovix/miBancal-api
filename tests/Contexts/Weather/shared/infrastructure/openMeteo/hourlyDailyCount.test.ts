import { describe, expect, it } from '@jest/globals';

import { hourlyDailyCount } from '../../../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/hourlyDailyCount.js';

const atLeastNinety = (value: number): boolean => value >= 90;

const hoursOf = (date: string, count: number): string[] =>
  Array.from(
    { length: count },
    (_, hour) => `${date}T${String(hour % 24).padStart(2, '0')}:00`
  );

describe('hourlyDailyCount', () => {
  it('counts the hours of each local day that meet the rule', () => {
    const counts = hourlyDailyCount(
      [
        '2026-11-21T00:00',
        '2026-11-21T01:00',
        '2026-11-21T02:00',
        '2026-11-22T00:00'
      ],
      [95, 90, 89.9, 80],
      atLeastNinety
    );

    expect(Object.fromEntries(counts)).toEqual({
      '2026-11-21': 2,
      '2026-11-22': 0
    });
  });

  it('gives no count to a day with a missing hour', () => {
    const counts = hourlyDailyCount(
      ['2026-11-21T00:00', '2026-11-21T01:00', '2026-11-22T00:00'],
      [95, null, 95],
      atLeastNinety
    );

    expect(counts.has('2026-11-21')).toBe(false);
    expect(counts.get('2026-11-22')).toBe(1);
  });

  it('gives no count to a day with a value that is not a finite number', () => {
    const counts = hourlyDailyCount(
      ['2026-11-21T00:00', '2026-11-21T01:00'],
      [95, Number.NaN],
      atLeastNinety
    );

    expect(counts.has('2026-11-21')).toBe(false);
  });

  it('counts every hour of a day that has 23 or 25 hours', () => {
    const counts = hourlyDailyCount(
      [...hoursOf('2026-03-29', 23), ...hoursOf('2026-10-25', 25)],
      [...new Array<number>(23).fill(95), ...new Array<number>(25).fill(95)],
      atLeastNinety
    );

    expect(Object.fromEntries(counts)).toEqual({
      '2026-03-29': 23,
      '2026-10-25': 25
    });
  });

  it('returns nothing for empty series', () => {
    expect(hourlyDailyCount([], [], atLeastNinety).size).toBe(0);
  });
});
