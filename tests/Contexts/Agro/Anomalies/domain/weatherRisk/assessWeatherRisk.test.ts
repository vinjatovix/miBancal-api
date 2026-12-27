import {
  assessWeatherRisk,
  outlookDays,
  type WeatherRiskEntry,
  weatherRiskEntryToPrimitives,
  type WeatherRiskView
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import type { Hemisphere } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/types/Hemisphere.js';
import type { DayWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { SiteWeatherMother } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { InfectionCriteriaMother } from './InfectionCriteriaMother.js';
import { RiskSeasonMother } from './RiskSeasonMother.js';
import { WeatherRiskViewMother } from './WeatherRiskViewMother.js';

const TODAY = '2026-07-15';
const FIRST_PAST_DAY = '2026-07-08';

const MILD: DayWeather = { mean: 20 };
const HUTTON_DAY: DayWeather = { min: 12, max: 22, humidHours: 8 };
const DRY_DAY: DayWeather = { min: 12, max: 22, humidHours: 1 };

const weatherFrom = (
  first: string,
  pattern: readonly (DayWeather | undefined)[],
  today = TODAY
): SiteWeatherMother => {
  const start = SiteWeatherMother.on(today);
  const days = new Map<string, DayWeather>();
  const firstDay = SiteWeatherMother.on(first).build().today;
  pattern.forEach((weather, offset) => {
    if (weather !== undefined) {
      days.set(firstDay.addDays(offset).toString(), weather);
    }
  });
  return start.withDayWeather(days);
};

const assess = (
  sheet: WeatherRiskView,
  site: SiteWeatherMother,
  hemisphere: Hemisphere = 'north'
): WeatherRiskEntry => {
  const weather = site.build();
  return assessWeatherRisk({
    sheet,
    days: outlookDays(weather),
    weather,
    hemisphere
  });
};

const constant = (weather: DayWeather, count: number): DayWeather[] =>
  Array.from({ length: count }, () => weather);

const withForecastUntil = (site: SiteWeatherMother, last: string) =>
  site.withLastForecastDay(last);

describe('assessWeatherRisk', () => {
  describe('a sheet without infection criteria', () => {
    const pest = WeatherRiskViewMother.pest();

    it('lists the 7 completed days before today and the forecast days from today', () => {
      const entry = assess(
        pest,
        withForecastUntil(
          weatherFrom(FIRST_PAST_DAY, constant(MILD, 10)),
          '2026-07-17'
        )
      );

      expect(entry.days.map(({ date }) => date.toString())).toEqual([
        '2026-07-08',
        '2026-07-09',
        '2026-07-10',
        '2026-07-11',
        '2026-07-12',
        '2026-07-13',
        '2026-07-14',
        '2026-07-15',
        '2026-07-16',
        '2026-07-17'
      ]);
    });

    it('lists the 16 days from today without weather when there is no forecast', () => {
      const entry = assess(
        pest,
        weatherFrom(FIRST_PAST_DAY, constant(MILD, 7))
      );

      expect(entry.days).toHaveLength(7 + 16);
      expect(entry.daysWithoutWeather).toBe(16);
    });

    it('marks the days in season and lists no infection event', () => {
      const entry = assess(
        pest,
        withForecastUntil(
          weatherFrom(FIRST_PAST_DAY, constant(MILD, 9)),
          '2026-07-16'
        )
      );

      expect(entry.days.every(({ inSeason }) => inSeason)).toBe(true);
      expect(entry.days.some((day) => 'infection' in day)).toBe(false);
      expect(entry.infectionEvents).toEqual([]);
      expect(entry.daysWithoutWeather).toBe(0);
    });

    it('follows the approximate flag of the season', () => {
      const site = weatherFrom(FIRST_PAST_DAY, constant(MILD, 8));

      expect(assess(pest, site).approximate).toBe(false);
      expect(
        assess(
          WeatherRiskViewMother.pest({
            riskSeason: RiskSeasonMother.allYear({ approximate: true })
          }),
          site
        ).approximate
      ).toBe(true);
    });

    it('answers its primitives', () => {
      const entry = assess(
        WeatherRiskViewMother.pest(),
        withForecastUntil(weatherFrom(FIRST_PAST_DAY, [MILD]), TODAY)
      );

      const primitives = weatherRiskEntryToPrimitives(entry);

      expect(primitives).toMatchObject({
        slug: 'arana-roja',
        name: 'Araña roja',
        category: 'pest',
        scientificName: 'Tetranychus urticae',
        approximate: false,
        infectionEvents: []
      });
      expect(primitives.days[0]).toStrictEqual({
        date: FIRST_PAST_DAY,
        inSeason: true
      });
    });

    it('leaves out the scientific name of a sheet without one', () => {
      const entry = assess(
        WeatherRiskViewMother.withoutScientificName(),
        weatherFrom(FIRST_PAST_DAY, [MILD])
      );

      expect(weatherRiskEntryToPrimitives(entry)).not.toHaveProperty(
        'scientificName'
      );
    });
  });

  describe('a sheet with infection criteria', () => {
    const disease = WeatherRiskViewMother.disease();

    it('marks the infection state of each day and lists the events', () => {
      const pattern = [
        ...constant(DRY_DAY, 7),
        HUTTON_DAY,
        HUTTON_DAY,
        DRY_DAY
      ];

      const entry = assess(
        disease,
        withForecastUntil(weatherFrom(FIRST_PAST_DAY, pattern), '2026-07-17')
      );

      expect(entry.days.map(({ infection }) => infection)).toEqual([
        ...new Array<string>(7).fill('notMet'),
        'met',
        'met',
        'notMet'
      ]);
      expect(weatherRiskEntryToPrimitives(entry).infectionEvents).toStrictEqual(
        [
          {
            firstDay: TODAY,
            requirementMetOn: '2026-07-16',
            lastDay: '2026-07-16',
            timing: 'underWay'
          }
        ]
      );
    });

    it('counts each day without weather once, whatever makes it so', () => {
      const entry = assess(
        disease,
        withForecastUntil(
          weatherFrom(FIRST_PAST_DAY, [undefined, { mean: 20 }, DRY_DAY]),
          '2026-07-09'
        )
      );

      expect(entry.daysWithoutWeather).toBe(2);
    });

    it('does not count a day without humid hours when the rule is on rain alone', () => {
      const rainOnly = WeatherRiskViewMother.disease({
        infectionCriteria: InfectionCriteriaMother.rainOnly(10)
      });
      const rainy: DayWeather = { mean: 17, min: 12, precipitation: 12 };
      const withoutRain: DayWeather = { mean: 17, min: 12 };

      const entryOf = (pattern: DayWeather[]): WeatherRiskEntry =>
        assess(
          rainOnly,
          withForecastUntil(weatherFrom(FIRST_PAST_DAY, pattern), '2026-07-09')
        );

      expect(entryOf([rainy, rainy]).daysWithoutWeather).toBe(0);
      expect(entryOf([rainy, withoutRain]).daysWithoutWeather).toBe(1);
    });

    it('is approximate when the criteria are', () => {
      const entry = assess(
        WeatherRiskViewMother.disease({
          infectionCriteria: InfectionCriteriaMother.approximate()
        }),
        weatherFrom(FIRST_PAST_DAY, [MILD])
      );

      expect(entry.approximate).toBe(true);
    });
  });

  describe('out of season', () => {
    it('has no day in season and counts nothing without weather outside the season months', () => {
      const autumn = WeatherRiskViewMother.diseaseWithSeasonOnly({
        riskSeason: RiskSeasonMother.withBand(10, 30, { months: [10, 11] })
      });

      const entry = assess(
        autumn,
        withForecastUntil(weatherFrom(FIRST_PAST_DAY, []), '2026-07-20')
      );

      expect(entry.days.some(({ inSeason }) => inSeason)).toBe(false);
      expect(entry.daysWithoutWeather).toBe(0);
    });

    it('has no day in season when every day is outside the band', () => {
      const entry = assess(
        WeatherRiskViewMother.pest({
          riskSeason: RiskSeasonMother.allYear({
            meanTemperature: { min: 25, max: 35 }
          })
        }),
        withForecastUntil(
          weatherFrom(FIRST_PAST_DAY, constant(MILD, 10)),
          '2026-07-17'
        )
      );

      expect(entry.days.some(({ inSeason }) => inSeason)).toBe(false);
      expect(entry.daysWithoutWeather).toBe(0);
    });

    it('shows why there is nothing to watch without past weather or forecast', () => {
      const entry = assess(
        WeatherRiskViewMother.pest(),
        weatherFrom(FIRST_PAST_DAY, [])
      );

      expect(entry.days.some(({ inSeason }) => inSeason)).toBe(false);
      expect(entry.daysWithoutWeather).toBe(entry.days.length);
    });

    it('is approximate in the southern hemisphere', () => {
      const entry = assess(
        WeatherRiskViewMother.pest(),
        weatherFrom(FIRST_PAST_DAY, [MILD]),
        'south'
      );

      expect(entry.approximate).toBe(true);
    });
  });
});
