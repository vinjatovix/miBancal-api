import { describe, expect, it } from '@jest/globals';

import { hourlyDailyMean } from '../../../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/hourlyDailyMean.js';

describe('hourlyDailyMean', () => {
  it('averages the hourly values of each local day', () => {
    const means = hourlyDailyMean(
      ['2026-11-21T00:00', '2026-11-21T01:00', '2026-11-22T00:00'],
      [10, 12, 4]
    );

    expect(Object.fromEntries(means)).toEqual({
      '2026-11-21': 11,
      '2026-11-22': 4
    });
  });

  it('ignores hours without a value', () => {
    const means = hourlyDailyMean(
      ['2026-11-21T00:00', '2026-11-21T01:00', '2026-11-21T02:00'],
      [10, null, 14]
    );

    expect(means.get('2026-11-21')).toBe(12);
  });

  it('omits a day with no valid hour', () => {
    const means = hourlyDailyMean(
      ['2026-11-21T00:00', '2026-11-22T00:00'],
      [10, null]
    );

    expect(means.has('2026-11-22')).toBe(false);
  });

  it('rounds the mean to three decimals', () => {
    const means = hourlyDailyMean(
      ['2026-11-21T00:00', '2026-11-21T01:00', '2026-11-21T02:00'],
      [0.257, 0.258, 0.258]
    );

    expect(means.get('2026-11-21')).toBe(0.258);
  });
});
