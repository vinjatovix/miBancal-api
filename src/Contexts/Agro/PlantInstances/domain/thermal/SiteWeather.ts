import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export type DayTemperatures = { readonly min: number; readonly max: number };

export type ForecastDayTemperatures = {
  readonly day: CalendarDate;
} & DayTemperatures;

export interface TypicalTemperatures {
  on(day: CalendarDate): DayTemperatures;
}

export interface SiteWeather {
  readonly today: CalendarDate;
  readonly forecast: ReadonlyArray<ForecastDayTemperatures>;
  readonly typical?: TypicalTemperatures;
  pastOn(day: CalendarDate): DayTemperatures | undefined;
}
