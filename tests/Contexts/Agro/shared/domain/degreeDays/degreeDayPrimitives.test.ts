import {
  oneDecimal,
  projectionToPrimitives,
  ProjectionUnavailableReason
} from '../../../../../../src/Contexts/Agro/shared/domain/degreeDays/index.js';
import { day } from '../siteWeather/SiteWeatherMother.js';

describe('degree day primitives', () => {
  describe('projectionToPrimitives', () => {
    it('writes a forecast projection with its expected day', () => {
      expect(
        projectionToPrimitives({
          kind: 'forecast',
          expectedAt: day('2026-06-15')
        })
      ).toStrictEqual({ kind: 'forecast', expectedAt: '2026-06-15' });
    });

    it('writes a typical range with both ends', () => {
      expect(
        projectionToPrimitives({
          kind: 'typicalRange',
          earliestAt: day('2026-07-01'),
          latestAt: day('2026-07-20')
        })
      ).toStrictEqual({
        kind: 'typicalRange',
        earliestAt: '2026-07-01',
        latestAt: '2026-07-20'
      });
    });

    it('writes a typical range whose latest end lies beyond the horizon', () => {
      expect(
        projectionToPrimitives({
          kind: 'typicalRange',
          earliestAt: day('2026-07-01'),
          latestAfter: day('2027-06-10')
        })
      ).toStrictEqual({
        kind: 'typicalRange',
        earliestAt: '2026-07-01',
        latestAfter: '2027-06-10'
      });
    });

    it('writes an unavailable projection with its reason', () => {
      expect(
        projectionToPrimitives({
          kind: 'unavailable',
          reason: ProjectionUnavailableReason.notReachedWithinYear
        })
      ).toStrictEqual({ kind: 'unavailable', reason: 'notReachedWithinYear' });
    });
  });

  describe('oneDecimal', () => {
    it.each([
      [12.34, 12.3],
      [12.35, 12.4],
      [12, 12],
      [0.04, 0]
    ])('rounds %d to %d', (value, expected) => {
      expect(oneDecimal(value)).toBe(expected);
    });
  });
});
