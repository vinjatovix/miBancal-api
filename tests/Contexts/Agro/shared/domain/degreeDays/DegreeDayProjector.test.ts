import {
  DegreeDayProjector,
  type DegreeDayProjection
} from '../../../../../../src/Contexts/Agro/shared/domain/degreeDays/index.js';
import type { SiteWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { PlantThermalBuilder } from '../../../Plants/domain/mothers/PlantThermalBuilder.js';
import {
  day,
  SiteWeatherMother,
  temperatures
} from '../siteWeather/SiteWeatherMother.js';

const TODAY = '2026-06-10';
const PROFILE = PlantThermalBuilder.tomato()
  .withBaseTemperature(10)
  .withUpperCutoff(30)
  .build();
const FIFTEEN_A_DAY = temperatures(20, 30);

const project = (
  weather: SiteWeather,
  remainingGdd: number,
  startDay = weather.today.toString()
): DegreeDayProjection =>
  DegreeDayProjector.project({
    startDay: day(startDay),
    remainingGdd,
    weather,
    profile: PROFILE
  });

const datesOf = (projection: DegreeDayProjection): Record<string, string> =>
  Object.fromEntries(
    Object.entries(projection).map(([key, value]) => [key, String(value)])
  );

describe('DegreeDayProjector', () => {
  const sixteenDays = SiteWeatherMother.on(TODAY).withForecast(FIFTEEN_A_DAY);

  it('gives the forecast day on which the target is reached', () => {
    expect(datesOf(project(sixteenDays.build(), 85))).toEqual({
      kind: 'forecast',
      expectedAt: '2026-06-15'
    });
  });

  it('gives the day on which the sum reaches the target exactly', () => {
    expect(datesOf(project(sixteenDays.build(), 75))).toEqual({
      kind: 'forecast',
      expectedAt: '2026-06-14'
    });
  });

  it('continues with typical temperatures 1.5 °C warmer and cooler after the forecast', () => {
    const weather = sixteenDays.withTypical(temperatures(16, 26)).build();

    expect(datesOf(project(weather, 16 * 15 + 160))).toEqual({
      kind: 'typicalRange',
      earliestAt: '2026-07-08',
      latestAt: '2026-07-12'
    });
  });

  it('bounds the range by the limit day when the cool run does not reach the target', () => {
    const weather = SiteWeatherMother.on(TODAY)
      .withTypical(temperatures(7, 10))
      .build();

    expect(datesOf(project(weather, 100))).toEqual({
      kind: 'typicalRange',
      earliestAt: '2026-10-21',
      latestAfter: '2027-06-10'
    });
  });

  it('cannot project when even the warm run does not reach the target within a year', () => {
    const weather = SiteWeatherMother.on(TODAY)
      .withTypical(temperatures(2, 8))
      .build();

    expect(project(weather, 100)).toEqual({
      kind: 'unavailable',
      reason: 'notReachedWithinYear'
    });
  });

  describe('with a last day earlier than a year ahead', () => {
    const weather = sixteenDays.withTypical(temperatures(16, 26)).build();
    const projectUntil = (
      until: string,
      remainingGdd = 16 * 15 + 160
    ): DegreeDayProjection =>
      DegreeDayProjector.project({
        startDay: weather.today,
        remainingGdd,
        weather,
        profile: PROFILE,
        until: day(until)
      });

    it('ignores the forecast days after that day', () => {
      expect(projectUntil('2026-06-13', 85)).toEqual({
        kind: 'unavailable',
        reason: 'notReachedWithinYear'
      });
    });

    it('bounds the range by that day when the cool run reaches the target later', () => {
      expect(datesOf(projectUntil('2026-07-10'))).toEqual({
        kind: 'typicalRange',
        earliestAt: '2026-07-08',
        latestAfter: '2026-07-10'
      });
    });

    it('cannot project when even the warm run reaches the target after that day', () => {
      expect(projectUntil('2026-07-07')).toEqual({
        kind: 'unavailable',
        reason: 'notReachedWithinYear'
      });
    });
  });

  it('counts the year from a planned sowing day, not from today', () => {
    const weather = sixteenDays.withTypical(FIFTEEN_A_DAY).build();

    expect(datesOf(project(weather, 4_050, '2026-12-27'))).toEqual({
      kind: 'typicalRange',
      earliestAt: '2027-09-10',
      latestAt: '2027-10-22'
    });
  });

  it('cannot project beyond the forecast without typical temperatures', () => {
    expect(project(sixteenDays.build(), 1_000)).toEqual({
      kind: 'unavailable',
      reason: 'typicalTemperaturesUnavailable'
    });
  });

  it('starts the typical runs on the start day when there is no forecast', () => {
    const weather = SiteWeatherMother.on(TODAY)
      .withTypical(FIFTEEN_A_DAY)
      .build();

    expect(datesOf(project(weather, 30))).toEqual({
      kind: 'typicalRange',
      earliestAt: '2026-06-11',
      latestAt: '2026-06-12'
    });
  });

  it('skips forecast days before a planned sowing day', () => {
    const hot = temperatures(40, 40);
    const weather = SiteWeatherMother.on(TODAY)
      .withForecast([
        hot,
        hot,
        hot,
        ...Array.from({ length: 13 }, () => FIFTEEN_A_DAY)
      ])
      .build();

    expect(datesOf(project(weather, 30, '2026-06-13'))).toEqual({
      kind: 'forecast',
      expectedAt: '2026-06-14'
    });
  });

  it('goes straight to typical days when the start day is after the last forecast day', () => {
    const weather = sixteenDays.withTypical(FIFTEEN_A_DAY).build();

    expect(datesOf(project(weather, 30, '2026-06-30'))).toEqual({
      kind: 'typicalRange',
      earliestAt: '2026-07-01',
      latestAt: '2026-07-02'
    });
  });

  it('continues on 1 January after 31 December', () => {
    const weather = SiteWeatherMother.on('2026-12-25')
      .withTypical(FIFTEEN_A_DAY)
      .build();

    expect(datesOf(project(weather, 15.75 * 10))).toMatchObject({
      earliestAt: '2027-01-03'
    });
  });

  it("uses the table's entry for 29 February of a leap year", () => {
    const weather = SiteWeatherMother.on('2028-02-27')
      .withTypical((date) =>
        date.toString() === '2028-02-29'
          ? temperatures(40, 40)
          : temperatures(0, 0)
      )
      .build();

    expect(datesOf(project(weather, 20))).toEqual({
      kind: 'typicalRange',
      earliestAt: '2028-02-29',
      latestAt: '2028-02-29'
    });
  });

  it.each([250, 400, 900, 1_500, 2_000])(
    'never gives an earliest day after the latest one for %i degree days',
    (remaining) => {
      const weather = sixteenDays
        .withTypical((date) =>
          temperatures(8 + Math.abs(date.daysUntil(day(TODAY)) % 7), 24)
        )
        .build();

      const range = datesOf(project(weather, remaining));

      expect(Object.keys(range).sort((a, b) => a.localeCompare(b))).toEqual([
        'earliestAt',
        'kind',
        'latestAt'
      ]);
      expect(range.kind).toBe('typicalRange');
      expect(String(range.latestAt) >= String(range.earliestAt)).toBe(true);
    }
  );
});
