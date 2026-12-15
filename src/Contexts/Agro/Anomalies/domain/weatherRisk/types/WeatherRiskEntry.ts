import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { WeatherRiskCategory } from './WeatherRiskView.js';

export const INFECTION_DAY_STATES = [
  'met',
  'notMet',
  'withoutWeather'
] as const;

export type InfectionDayState = (typeof INFECTION_DAY_STATES)[number];

export const EVENT_TIMINGS = ['ended', 'underWay', 'expected'] as const;

export type EventTiming = (typeof EVENT_TIMINGS)[number];

export type WeatherRiskDay = {
  readonly date: CalendarDate;
  readonly inSeason: boolean;
  readonly infection?: InfectionDayState;
};

export type InfectionEvent = {
  readonly firstDay: CalendarDate;
  readonly requirementMetOn: CalendarDate;
  readonly lastDay: CalendarDate;
  readonly timing: EventTiming;
};

export type WeatherRiskEntry = {
  readonly slug: string;
  readonly name: string;
  readonly category: WeatherRiskCategory;
  readonly scientificName?: string;
  readonly approximate: boolean;
  readonly daysWithoutWeather: number;
  readonly days: readonly WeatherRiskDay[];
  readonly infectionEvents: readonly InfectionEvent[];
};

export type WeatherRiskDayPrimitives = {
  date: string;
  inSeason: boolean;
  infection?: InfectionDayState;
};

export type InfectionEventPrimitives = {
  firstDay: string;
  requirementMetOn: string;
  lastDay: string;
  timing: EventTiming;
};

export type WeatherRiskEntryPrimitives = {
  slug: string;
  name: string;
  category: WeatherRiskCategory;
  scientificName?: string;
  approximate: boolean;
  daysWithoutWeather: number;
  days: WeatherRiskDayPrimitives[];
  infectionEvents: InfectionEventPrimitives[];
};
