import { describe, expect, it } from '@jest/globals';

import { ArchiveHorizon } from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { civilDaysInclusive } from '../../../../../src/Contexts/Weather/shared/domain/index.js';

const horizonAt = (instant: string): ArchiveHorizon =>
  ArchiveHorizon.at(new Date(instant));

describe('ArchiveHorizon', () => {
  it('places the latest finalized day five days before today', () => {
    expect(horizonAt('2026-11-25T12:00:00.000Z').latestFinalized).toBe(
      '2026-11-20'
    );
  });

  it('follows the UTC calendar day around midnight', () => {
    expect(horizonAt('2026-11-25T23:59:59.999Z').latestFinalized).toBe(
      '2026-11-20'
    );
    expect(horizonAt('2026-11-26T00:00:00.001Z').latestFinalized).toBe(
      '2026-11-21'
    );
  });

  it.each([
    ['2026-11-25T08:00:00.000Z', '2026-11-20', '2021-11-21', 1_826],
    ['2028-03-05T08:00:00.000Z', '2028-02-29', '2023-03-01', 1_827],
    ['2027-01-06T08:00:00.000Z', '2027-01-01', '2022-01-02', 1_826]
  ])(
    'at %s the five years end on %s and start on %s',
    (instant, latestFinalized, fiveYearStart, days) => {
      const horizon = horizonAt(instant);

      expect(horizon.latestFinalized).toBe(latestFinalized);
      expect(horizon.fiveYearStart).toBe(fiveYearStart);
      expect(civilDaysInclusive(horizon.fiveYearStart, latestFinalized)).toBe(
        days
      );
    }
  );
});
