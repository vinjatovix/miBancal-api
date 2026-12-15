import {
  type InfectionCriteriaPrimitives,
  judgeWeatherRiskDay,
  type JudgedWeatherRiskDay,
  type RiskSeasonPrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import type { Hemisphere } from '../../../../../../src/Contexts/Agro/Locations/domain/entities/types/Hemisphere.js';
import type { DayWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { day } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';
import { InfectionCriteriaMother } from './InfectionCriteriaMother.js';
import { RiskSeasonMother } from './RiskSeasonMother.js';

const JULY_DAY = '2026-07-15';
const JUNE_DAY = '2026-06-15';
const JANUARY_DAY = '2026-01-15';
const OCTOBER_DAY = '2026-10-15';

const SUMMER = RiskSeasonMother.withBand(15, 30, { months: [6, 7, 8] });
const HUTTON = InfectionCriteriaMother.hutton();

const HUTTON_DAY: DayWeather = { min: 12, max: 22, humidHours: 8 };

type Judgement = {
  date?: string;
  weather?: DayWeather | undefined;
  riskSeason?: RiskSeasonPrimitives;
  infectionCriteria?: InfectionCriteriaPrimitives;
  hemisphere?: Hemisphere;
};

const judged = ({
  date = JULY_DAY,
  weather,
  riskSeason = SUMMER,
  infectionCriteria,
  hemisphere = 'north'
}: Judgement): JudgedWeatherRiskDay =>
  judgeWeatherRiskDay({
    date: day(date),
    weather,
    riskSeason,
    infectionCriteria,
    hemisphere
  });

const inSeason = (judgement: Judgement): boolean =>
  judged(judgement).day.inSeason;

const infection = (weather: DayWeather | undefined, date = JULY_DAY) =>
  judged({ date, weather, infectionCriteria: HUTTON }).day.infection;

describe('judgeWeatherRiskDay', () => {
  describe('season', () => {
    it.each([15, 22, 30])(
      'is in season in a season month with a mean of %d °C in the band',
      (mean) => {
        expect(inSeason({ weather: { mean } })).toBe(true);
      }
    );

    it.each([14.9, 30.1])(
      'is not in season with a mean of %d °C outside the band',
      (mean) => {
        expect(inSeason({ weather: { mean } })).toBe(false);
      }
    );

    it('is not in season outside the season months, whatever the weather', () => {
      expect(inSeason({ date: OCTOBER_DAY, weather: { mean: 20 } })).toBe(
        false
      );
    });

    it('takes the middle of the minimum and the maximum when the mean is unknown', () => {
      expect(inSeason({ weather: { min: 10, max: 24 } })).toBe(true);
      expect(inSeason({ weather: { min: 2, max: 20 } })).toBe(false);
    });

    it.each([
      ['no weather', undefined],
      ['only a minimum', { min: 12 }]
    ])(
      'is not in season with %s and counts the day without weather',
      (_case, weather) => {
        expect(judged({ weather })).toEqual({
          day: { date: day(JULY_DAY), inSeason: false },
          withoutWeather: true
        });
      }
    );

    it('does not count a day outside the season months without weather', () => {
      expect(
        judged({ date: OCTOBER_DAY, weather: undefined }).withoutWeather
      ).toBe(false);
    });

    it('does not count a season-month day with a known mean without weather', () => {
      expect(judged({ weather: { mean: 40 } }).withoutWeather).toBe(false);
    });

    it('has no infection state for a sheet without criteria', () => {
      expect(judged({ weather: HUTTON_DAY }).day).not.toHaveProperty(
        'infection'
      );
    });
  });

  describe('season across the year end and in the south', () => {
    const OCTOBER_TO_APRIL = RiskSeasonMother.wrappingYearEnd({
      meanTemperature: { min: 0, max: 30 }
    });

    it.each([
      [JANUARY_DAY, true],
      [OCTOBER_DAY, true],
      [JUNE_DAY, false]
    ])(
      'judges %s against a season wrapping the year end as %s',
      (date, expected) => {
        expect(
          inSeason({
            date,
            weather: { mean: 10 },
            riskSeason: OCTOBER_TO_APRIL
          })
        ).toBe(expected);
      }
    );

    it('accepts a single-month season', () => {
      const july = RiskSeasonMother.withBand(15, 30, { months: [7] });

      expect(inSeason({ weather: { mean: 20 }, riskSeason: july })).toBe(true);
      expect(
        inSeason({ date: JUNE_DAY, weather: { mean: 20 }, riskSeason: july })
      ).toBe(false);
    });

    it('still asks for the band in a twelve-month season', () => {
      const allYear = RiskSeasonMother.allYear({
        meanTemperature: { min: 15, max: 30 }
      });

      expect(inSeason({ weather: { mean: 20 }, riskSeason: allYear })).toBe(
        true
      );
      expect(inSeason({ weather: { mean: 5 }, riskSeason: allYear })).toBe(
        false
      );
    });

    it('matches a July day in the south against a January season', () => {
      const january = RiskSeasonMother.withBand(5, 25, { months: [1] });

      expect(
        inSeason({
          weather: { mean: 10 },
          riskSeason: january,
          hemisphere: 'south'
        })
      ).toBe(true);
      expect(
        inSeason({
          date: JANUARY_DAY,
          weather: { mean: 10 },
          riskSeason: january,
          hemisphere: 'south'
        })
      ).toBe(false);
    });

    it('keeps the criteria unchanged in the south', () => {
      const january = RiskSeasonMother.withBand(5, 25, { months: [1] });

      expect(
        judged({
          weather: HUTTON_DAY,
          riskSeason: january,
          infectionCriteria: HUTTON,
          hemisphere: 'south'
        }).day.infection
      ).toBe('met');
    });
  });

  describe('infection', () => {
    it('is met when every requirement holds', () => {
      expect(infection(HUTTON_DAY)).toBe('met');
    });

    it('is not met outside the season months, whatever the weather', () => {
      expect(infection(HUTTON_DAY, OCTOBER_DAY)).toBe('notMet');
      expect(infection(undefined, OCTOBER_DAY)).toBe('notMet');
    });

    it.each([
      ['a minimum below the requirement', { ...HUTTON_DAY, min: 9.9 }],
      ['too few humid hours', { ...HUTTON_DAY, humidHours: 5 }]
    ])('is not met with %s', (_case, weather) => {
      expect(infection(weather)).toBe('notMet');
    });

    it('counts the requirement bounds as met', () => {
      expect(infection({ min: 10, max: 20, humidHours: 6 })).toBe('met');
    });

    it('is not met when a requirement fails even with a missing measurement', () => {
      expect(infection({ min: 5, max: 20 })).toBe('notMet');
    });

    it('is without weather when a measurement is missing and none fails', () => {
      expect(infection({ min: 12, max: 20 })).toBe('withoutWeather');
      expect(infection({ humidHours: 9 })).toBe('withoutWeather');
    });

    it('can be in season and without weather at once', () => {
      expect(
        judged({ weather: { mean: 20 }, infectionCriteria: HUTTON })
      ).toEqual({
        day: {
          date: day(JULY_DAY),
          inSeason: true,
          infection: 'withoutWeather'
        },
        withoutWeather: true
      });
    });

    it('checks the mean band of the criteria', () => {
      const band = InfectionCriteriaMother.withMeanBand(15, 25);
      const outcome = (weather: DayWeather) =>
        judged({ weather, infectionCriteria: band }).day.infection;

      expect(outcome({ mean: 20, humidHours: 7 })).toBe('met');
      expect(outcome({ mean: 26, humidHours: 7 })).toBe('notMet');
    });

    it('checks the minimum precipitation of the criteria', () => {
      const rainy = InfectionCriteriaMother.withPrecipitation(2);
      const outcome = (weather: DayWeather) =>
        judged({ weather, infectionCriteria: rainy }).day.infection;

      expect(outcome({ ...HUTTON_DAY, precipitation: 2 })).toBe('met');
      expect(outcome({ ...HUTTON_DAY, precipitation: 1.9 })).toBe('notMet');
      expect(outcome(HUTTON_DAY)).toBe('withoutWeather');
    });
  });

  describe('open bands', () => {
    const WARM_ENOUGH = RiskSeasonMother.withMinimumOnly(12.8, {
      months: [6, 7, 8]
    });
    const COOL_ENOUGH = RiskSeasonMother.withMaximumOnly(20, {
      months: [6, 7, 8]
    });

    it.each([
      [12.8, true],
      [35, true],
      [12.7, false]
    ])(
      'judges a mean of %d °C against a season with a minimum only as %s',
      (mean, expected) => {
        expect(inSeason({ weather: { mean }, riskSeason: WARM_ENOUGH })).toBe(
          expected
        );
      }
    );

    it.each([
      [20, true],
      [20.1, false]
    ])(
      'judges a mean of %d °C against a season with a maximum only as %s',
      (mean, expected) => {
        expect(inSeason({ weather: { mean }, riskSeason: COOL_ENOUGH })).toBe(
          expected
        );
      }
    );

    it('meets a criteria band with a minimum only on a hot day', () => {
      expect(
        judged({
          weather: { mean: 30, humidHours: 8 },
          infectionCriteria: InfectionCriteriaMother.withOpenMeanBand({
            min: 10
          })
        }).day.infection
      ).toBe('met');
    });
  });

  describe('infection on a rule on rain alone', () => {
    const RAIN_ONLY = InfectionCriteriaMother.rainOnly(10);
    const RAINY_DAY: DayWeather = { min: 12, max: 22, precipitation: 12 };

    const rainJudged = (weather: DayWeather): JudgedWeatherRiskDay =>
      judged({ weather, infectionCriteria: RAIN_ONLY });

    it('is met on a day of enough rain with no humid-hours figure, and the day has weather', () => {
      const { day: judgedDay, withoutWeather } = rainJudged(RAINY_DAY);

      expect(judgedDay.infection).toBe('met');
      expect(withoutWeather).toBe(false);
    });

    it('ignores the humid hours of the day', () => {
      expect(rainJudged({ ...RAINY_DAY, humidHours: 0 }).day.infection).toBe(
        'met'
      );
    });

    it('is not met on a day of too little rain', () => {
      expect(rainJudged({ ...RAINY_DAY, precipitation: 5 }).day.infection).toBe(
        'notMet'
      );
    });

    it('is without weather when the rain figure is missing', () => {
      expect(rainJudged({ min: 12, max: 22 }).day.infection).toBe(
        'withoutWeather'
      );
    });

    it('is not met when the rain fails even with the minimum missing', () => {
      expect(rainJudged({ mean: 17, precipitation: 5 }).day.infection).toBe(
        'notMet'
      );
    });
  });
});
