import type { DayWeather } from '../../../shared/domain/siteWeather/index.js';
import type {
  DayState,
  FavourableConditionsPrimitives,
  FavourableHumidityRange,
  FavourableTemperatureRange,
  FavourableWetLeaves
} from './types/index.js';

type Criterion = 'met' | 'failed' | 'unknown';

const HOURS_PER_DAY = 24;
const PERCENT = 100;

const meanTemperatureOf = (
  weather: DayWeather | undefined
): number | undefined => {
  if (weather?.mean !== undefined) return weather.mean;
  if (weather?.min === undefined || weather.max === undefined) return undefined;
  return (weather.min + weather.max) / 2;
};

const expectedWetLeafHours = (
  weather: DayWeather | undefined
): number | undefined => {
  const probability = weather?.leafWetnessProbabilityMean;
  return probability === undefined
    ? undefined
    : (probability * HOURS_PER_DAY) / PERCENT;
};

const criterionOf = (
  measurement: number | undefined,
  isMet: (value: number) => boolean
): Criterion => {
  if (measurement === undefined) return 'unknown';
  return isMet(measurement) ? 'met' : 'failed';
};

const temperatureCriterion = (
  { min, max }: FavourableTemperatureRange,
  weather: DayWeather | undefined
): Criterion =>
  criterionOf(meanTemperatureOf(weather), (mean) => mean >= min && mean <= max);

const humidityCriterion = (
  { min, max }: FavourableHumidityRange,
  weather: DayWeather | undefined
): Criterion =>
  criterionOf(
    weather?.relativeHumidityMean,
    (humidity) =>
      (min === undefined || humidity >= min) &&
      (max === undefined || humidity <= max)
  );

const wetLeavesCriterion = (
  { minHours }: FavourableWetLeaves,
  weather: DayWeather | undefined
): Criterion =>
  criterionOf(expectedWetLeafHours(weather), (hours) => hours >= minHours);

const criteriaOf = (
  { temperature, humidity, wetLeaves }: FavourableConditionsPrimitives,
  weather: DayWeather | undefined
): Criterion[] => [
  temperatureCriterion(temperature, weather),
  ...(humidity === undefined ? [] : [humidityCriterion(humidity, weather)]),
  ...(wetLeaves === undefined ? [] : [wetLeavesCriterion(wetLeaves, weather)])
];

export const judgeDay = (
  conditions: FavourableConditionsPrimitives,
  weather: DayWeather | undefined
): DayState => {
  const criteria = criteriaOf(conditions, weather);
  if (criteria.includes('failed')) return 'notFavourable';
  if (criteria.includes('unknown')) return 'withoutWeather';
  return 'favourable';
};
