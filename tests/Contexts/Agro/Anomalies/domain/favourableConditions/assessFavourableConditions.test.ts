import {
  assessFavourableConditions,
  favourableConditionsEntryToPrimitives,
  outlookDays,
  type FavourableConditionsView
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
import type { DayWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { SiteWeatherMother } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { FavourableConditionsViewMother } from './FavourableConditionsViewMother.js';

const TODAY = '2026-11-28';
const LAST_FORECAST_DAY = '2026-12-13';
const MILD: DayWeather = { mean: 20, relativeHumidityMean: 85 };
const COLD: DayWeather = { mean: 5, relativeHumidityMean: 85 };

const weatherOver = (
  byDay: Record<string, DayWeather>,
  lastForecastDay: string = LAST_FORECAST_DAY
) =>
  SiteWeatherMother.on(TODAY)
    .withDayWeather(new Map(Object.entries(byDay)))
    .withLastForecastDay(lastForecastDay)
    .build();

const everyDayShown = (value: DayWeather): Record<string, DayWeather> =>
  Object.fromEntries(
    outlookDays(
      SiteWeatherMother.on(TODAY).withLastForecastDay(LAST_FORECAST_DAY).build()
    ).map((date) => [date.toString(), value])
  );

const entryFor = (
  sheet: FavourableConditionsView,
  byDay: Record<string, DayWeather>,
  lastForecastDay?: string
) => {
  const weather = weatherOver(byDay, lastForecastDay);
  return assessFavourableConditions({
    sheet,
    days: outlookDays(weather),
    weather
  });
};

describe('assessFavourableConditions', () => {
  it('names the sheet and its days in a row and marks every day shown', () => {
    const entry = entryFor(FavourableConditionsViewMother.base(), {
      ...everyDayShown(MILD),
      '2026-11-29': COLD
    });

    expect(entry).toMatchObject({
      slug: 'mildiu',
      name: 'Mildiu',
      category: 'disease',
      scientificName: 'Phytophthora infestans',
      consecutiveDays: 2,
      approximate: false,
      daysWithoutWeather: 0
    });
    expect(entry.days).toHaveLength(23);
    expect(
      entry.days.find(({ date }) => date.toString() === '2026-11-29')?.state
    ).toBe('notFavourable');
    expect(
      entry.stretches.map(({ firstDay, lastDay, timing }) => [
        firstDay.toString(),
        lastDay.toString(),
        timing
      ])
    ).toEqual([
      ['2026-11-21', TODAY, 'underWay'],
      ['2026-11-30', LAST_FORECAST_DAY, 'expected']
    ]);
  });

  it.each([
    ['marked approximate', true, FavourableConditionsViewMother.approximate()],
    [
      'needing wet leaves',
      true,
      FavourableConditionsViewMother.needingWetLeaves()
    ],
    ['neither', false, FavourableConditionsViewMother.base()]
  ])('is approximate for conditions %s: %s', (_case, approximate, sheet) => {
    expect(entryFor(sheet, everyDayShown(MILD)).approximate).toBe(approximate);
  });

  it('counts the days without weather', () => {
    const {
      ['2026-11-22']: _first,
      ['2026-12-01']: _second,
      ...rest
    } = everyDayShown(MILD);

    expect(
      entryFor(FavourableConditionsViewMother.base(), rest).daysWithoutWeather
    ).toBe(2);
  });

  it('writes every date as a calendar day and always carries the booleans', () => {
    const primitives = favourableConditionsEntryToPrimitives(
      entryFor(FavourableConditionsViewMother.base(), everyDayShown(MILD))
    );

    expect(primitives.days[0]).toEqual({
      date: '2026-11-21',
      state: 'favourable'
    });
    expect(primitives.stretches).toEqual([
      {
        firstDay: '2026-11-21',
        requirementMetOn: '2026-11-22',
        lastDay: LAST_FORECAST_DAY,
        timing: 'underWay'
      }
    ]);
    expect(primitives.approximate).toBe(false);
    expect(JSON.stringify(primitives)).not.toContain('null');
  });

  it('omits an absent scientific name', () => {
    const primitives = favourableConditionsEntryToPrimitives(
      entryFor(
        FavourableConditionsViewMother.withoutScientificName(),
        everyDayShown(MILD)
      )
    );

    expect(primitives).not.toHaveProperty('scientificName');
  });

  describe('with missing weather', () => {
    const stateOn = (
      entry: ReturnType<typeof entryFor>,
      date: string
    ): string | undefined =>
      entry.days.find((day) => day.date.toString() === date)?.state;

    it('marks past days absent from the site weather without weather and ends a run there', () => {
      const { ['2026-11-24']: _gap, ...rest } = everyDayShown(MILD);
      const entry = entryFor(FavourableConditionsViewMother.base(), rest);

      expect(stateOn(entry, '2026-11-24')).toBe('withoutWeather');
      expect(entry.daysWithoutWeather).toBe(1);
      expect(
        entry.stretches.map(({ firstDay, lastDay }) => [
          firstDay.toString(),
          lastDay.toString()
        ])
      ).toEqual([
        ['2026-11-21', '2026-11-23'],
        ['2026-11-25', LAST_FORECAST_DAY]
      ]);
    });

    it('lists the 16 days from today without weather when there is no forecast', () => {
      const past = Object.fromEntries(
        Object.entries(everyDayShown(MILD)).filter(([date]) => date < TODAY)
      );
      const weather = SiteWeatherMother.on(TODAY)
        .withDayWeather(new Map(Object.entries(past)))
        .build();
      const entry = assessFavourableConditions({
        sheet: FavourableConditionsViewMother.base(),
        days: outlookDays(weather),
        weather
      });

      expect(entry.days).toHaveLength(23);
      expect(entry.daysWithoutWeather).toBe(16);
      expect(entry.days.slice(0, 7).map(({ state }) => state)).toEqual(
        Array.from({ length: 7 }, () => 'favourable')
      );
    });

    it('marks past days without leaf wetness without weather for conditions needing wet leaves', () => {
      const entry = entryFor(
        FavourableConditionsViewMother.needingWetLeaves(),
        everyDayShown(MILD)
      );

      expect(entry.daysWithoutWeather).toBe(23);
      expect(entry.stretches).toEqual([]);
    });

    it.each([
      [
        'with a humidity range',
        'withoutWeather',
        FavourableConditionsViewMother.withConditions({
          humidity: { min: 80 }
        })
      ],
      [
        'without a humidity range',
        'favourable',
        FavourableConditionsViewMother.base()
      ]
    ])('judges a day missing humidity %s as %s', (_case, expected, sheet) => {
      const entry = entryFor(sheet, {
        ...everyDayShown(MILD),
        '2026-12-01': { mean: 20 }
      });

      expect(stateOn(entry, '2026-12-01')).toBe(expected);
    });

    it('marks the last forecast day without leaf wetness without weather for conditions needing it', () => {
      const wet: DayWeather = { mean: 20, leafWetnessProbabilityMean: 30 };
      const entry = entryFor(
        FavourableConditionsViewMother.needingWetLeaves(),
        {
          ...everyDayShown(wet),
          [LAST_FORECAST_DAY]: { mean: 20 }
        }
      );

      expect(stateOn(entry, LAST_FORECAST_DAY)).toBe('withoutWeather');
      expect(entry.daysWithoutWeather).toBe(1);
    });
  });
});
