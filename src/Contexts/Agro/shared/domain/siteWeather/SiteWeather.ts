import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export type DayTemperatures = { readonly min: number; readonly max: number };

export type ForecastDayTemperatures = {
  readonly day: CalendarDate;
} & DayTemperatures;

export type DayWeather = {
  readonly min?: number;
  readonly max?: number;
  readonly mean?: number;
  readonly relativeHumidityMean?: number;
  readonly leafWetnessProbabilityMean?: number;
};

export interface TypicalTemperatures {
  on(day: CalendarDate): DayTemperatures;
}

export interface SiteWeather {
  readonly today: CalendarDate;
  readonly forecast: ReadonlyArray<ForecastDayTemperatures>;
  readonly typical?: TypicalTemperatures;
  readonly lastForecastDay?: CalendarDate;
  pastOn(day: CalendarDate): DayTemperatures | undefined;
  weatherOn(day: CalendarDate): DayWeather | undefined;
}
