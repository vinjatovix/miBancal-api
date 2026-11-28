import {
  countFromIn,
  seasonContaining
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { day } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';

const boundsOf = (
  on: string,
  hemisphere: 'north' | 'south'
): [string, string] => {
  const { start, end } = seasonContaining(day(on), hemisphere);

  return [start.toString(), end.toString()];
};

describe('EmergenceSeason', () => {
  describe('seasonContaining', () => {
    it.each(['2026-01-01', '2026-07-01', '2026-12-31'])(
      'is the calendar year of %s in the north',
      (on) => {
        expect(boundsOf(on, 'north')).toEqual(['2026-01-01', '2026-12-31']);
      }
    );

    it.each(['2026-07-01', '2026-12-31', '2027-03-15', '2027-06-30'])(
      'runs from 1 July to 30 June around %s in the south',
      (on) => {
        expect(boundsOf(on, 'south')).toEqual(['2026-07-01', '2027-06-30']);
      }
    );

    it('starts the previous July for a southern day in June', () => {
      expect(boundsOf('2026-06-30', 'south')).toEqual([
        '2025-07-01',
        '2026-06-30'
      ]);
    });
  });

  describe('countFromIn', () => {
    const countFrom = (
      month: number,
      dayOfMonth: number,
      on: string,
      hemisphere: 'north' | 'south'
    ): string =>
      countFromIn(
        seasonContaining(day(on), hemisphere),
        { month, day: dayOfMonth },
        hemisphere
      ).toString();

    it.each([
      [1, 1, '2026-01-01'],
      [3, 1, '2026-03-01'],
      [12, 31, '2026-12-31']
    ])(
      'is month %i day %i of the season year in the north',
      (month, dayOfMonth, expected) => {
        expect(countFrom(month, dayOfMonth, '2026-05-05', 'north')).toBe(
          expected
        );
      }
    );

    it.each([
      [1, 1, '2026-07-10', '2026-07-01'],
      [3, 1, '2026-07-10', '2026-09-01'],
      [6, 30, '2026-07-10', '2026-12-30'],
      [7, 1, '2026-07-10', '2027-01-01'],
      [8, 31, '2026-07-10', '2027-02-28'],
      [8, 31, '2027-07-10', '2028-02-29'],
      [12, 31, '2026-07-10', '2027-06-30']
    ])(
      'shifts month %i day %i six months in the season of %s',
      (month, dayOfMonth, on, expected) => {
        expect(countFrom(month, dayOfMonth, on, 'south')).toBe(expected);
      }
    );
  });
});
