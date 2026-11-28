import { judgeDay } from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/judgeDay.js';
import type { DayWeather } from '../../../../../../src/Contexts/Agro/shared/domain/siteWeather/index.js';
import { FavourableConditionsMother } from './FavourableConditionsMother.js';

const { complete, humid, dry, wetLeaves } = FavourableConditionsMother;

const WITHIN_RANGE = 20;

describe('judgeDay', () => {
  describe('on the mean temperature, from 15 to 25 °C', () => {
    it.each([
      [15, 'favourable'],
      [25, 'favourable'],
      [14.9, 'notFavourable'],
      [25.1, 'notFavourable']
    ])('marks a mean of %d °C %s', (mean, state) => {
      expect(judgeDay(complete(), { mean })).toBe(state);
    });

    it('judges the midpoint of the minimum and the maximum without a mean', () => {
      expect(judgeDay(complete(), { min: 10, max: 20 })).toBe('favourable');
    });

    it('judges the mean over the midpoint when the day has both', () => {
      expect(judgeDay(complete(), { min: 10, max: 20, mean: 30 })).toBe(
        'notFavourable'
      );
    });

    it.each<[string, DayWeather]>([
      ['only a minimum', { min: 10 }],
      ['only a maximum', { max: 20 }],
      ['no temperature', { relativeHumidityMean: 90 }]
    ])('is without weather with %s', (_case, weather) => {
      expect(judgeDay(complete(), weather)).toBe('withoutWeather');
    });

    it('is without weather when the day has no weather at all', () => {
      expect(judgeDay(complete(), undefined)).toBe('withoutWeather');
    });
  });

  describe('on the mean relative humidity', () => {
    it.each([
      [80, 'favourable'],
      [70, 'notFavourable']
    ])('marks %d %% against a minimum of 80 %% %s', (humidity, state) => {
      expect(
        judgeDay(humid(80), {
          mean: WITHIN_RANGE,
          relativeHumidityMean: humidity
        })
      ).toBe(state);
    });

    it.each([
      [40, 'favourable'],
      [60, 'notFavourable']
    ])('marks %d %% against a maximum of 50 %% %s', (humidity, state) => {
      expect(
        judgeDay(dry(50), {
          mean: WITHIN_RANGE,
          relativeHumidityMean: humidity
        })
      ).toBe(state);
    });

    it('is without weather when a humidity range is set and the day has no humidity', () => {
      expect(judgeDay(humid(80), { mean: WITHIN_RANGE })).toBe(
        'withoutWeather'
      );
    });

    it('judges on the temperature alone when no humidity range is set', () => {
      expect(judgeDay(complete(), { mean: WITHIN_RANGE })).toBe('favourable');
    });

    it('is not favourable when the temperature fails, even without humidity', () => {
      expect(judgeDay(humid(80), { mean: 30 })).toBe('notFavourable');
    });
  });

  describe('on the expected hours of wet leaves, at least 6', () => {
    it.each([
      [30, 'favourable'],
      [25, 'favourable'],
      [20, 'notFavourable']
    ])('marks a probability of %d %% %s', (probability, state) => {
      expect(
        judgeDay(wetLeaves(6), {
          mean: WITHIN_RANGE,
          leafWetnessProbabilityMean: probability
        })
      ).toBe(state);
    });

    it('is without weather when the day has no leaf-wetness probability', () => {
      expect(judgeDay(wetLeaves(6), { mean: WITHIN_RANGE })).toBe(
        'withoutWeather'
      );
    });
  });
});
