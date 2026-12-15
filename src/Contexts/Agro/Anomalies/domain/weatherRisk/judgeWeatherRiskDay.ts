import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import type { DayWeather } from '../../../shared/domain/siteWeather/index.js';
import { seasonMonthOf } from '../hemisphereMonth.js';
import { isWithinBand } from './meanTemperatureBand.js';
import type {
  InfectionCriteriaPrimitives,
  InfectionDayState,
  RiskSeasonPrimitives,
  WeatherRiskDay
} from './types/index.js';

type RequirementState = 'met' | 'failed' | 'unknown';

export type WeatherRiskDayInput = {
  readonly date: CalendarDate;
  readonly weather: DayWeather | undefined;
  readonly riskSeason: RiskSeasonPrimitives;
  readonly infectionCriteria?: InfectionCriteriaPrimitives | undefined;
  readonly hemisphere: Hemisphere;
};

export type JudgedWeatherRiskDay = {
  readonly day: WeatherRiskDay;
  readonly withoutWeather: boolean;
};

const meanOf = (weather: DayWeather | undefined): number | undefined => {
  if (weather?.mean !== undefined) return weather.mean;
  if (weather?.min === undefined || weather.max === undefined) return undefined;
  return (weather.min + weather.max) / 2;
};

const isSeasonMonth = ({
  date,
  riskSeason,
  hemisphere
}: WeatherRiskDayInput): boolean =>
  riskSeason.months.includes(seasonMonthOf(date, hemisphere));

const requirementOf = (
  measurement: number | undefined,
  isMet: (value: number) => boolean
): RequirementState => {
  if (measurement === undefined) return 'unknown';
  return isMet(measurement) ? 'met' : 'failed';
};

const optionalRequirement = <T>(
  requirement: T | undefined,
  state: (requirement: T) => RequirementState
): RequirementState[] =>
  requirement === undefined ? [] : [state(requirement)];

const requirementStates = (
  weather: DayWeather | undefined,
  criteria: InfectionCriteriaPrimitives
): RequirementState[] => [
  ...optionalRequirement(criteria.minimumTemperature, (minimum) =>
    requirementOf(weather?.min, (min) => min >= minimum)
  ),
  ...optionalRequirement(criteria.meanTemperature, (band) =>
    requirementOf(meanOf(weather), (mean) => isWithinBand(mean, band))
  ),
  ...optionalRequirement(criteria.humidHours, (minimum) =>
    requirementOf(weather?.humidHours, (hours) => hours >= minimum)
  ),
  ...optionalRequirement(criteria.minimumPrecipitation, (minimum) =>
    requirementOf(weather?.precipitation, (rain) => rain >= minimum)
  )
];

const infectionStateOf = (
  states: readonly RequirementState[]
): InfectionDayState => {
  if (states.includes('failed')) return 'notMet';
  if (states.includes('unknown')) return 'withoutWeather';
  return 'met';
};

const infectionOn = (
  input: WeatherRiskDayInput,
  seasonMonth: boolean
): InfectionDayState | undefined => {
  if (input.infectionCriteria === undefined) return undefined;
  if (!seasonMonth) return 'notMet';
  return infectionStateOf(
    requirementStates(input.weather, input.infectionCriteria)
  );
};

export const judgeWeatherRiskDay = (
  input: WeatherRiskDayInput
): JudgedWeatherRiskDay => {
  const seasonMonth = isSeasonMonth(input);
  const mean = meanOf(input.weather);
  const infection = infectionOn(input, seasonMonth);
  const inSeason =
    seasonMonth &&
    mean !== undefined &&
    isWithinBand(mean, input.riskSeason.meanTemperature);

  return {
    day: {
      date: input.date,
      inSeason,
      ...(infection !== undefined && { infection })
    },
    withoutWeather:
      seasonMonth && (mean === undefined || infection === 'withoutWeather')
  };
};
