import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type {
  DayTemperatures,
  SiteWeather,
  TypicalTemperatures
} from '../siteWeather/index.js';
import { dailyDegreeDays, type DegreeDayProfile } from './dailyDegreeDays.js';
import {
  ProjectionUnavailableReason,
  type DegreeDayProjection
} from './DegreeDayProjection.js';

export const PROJECTION_HORIZON_DAYS = 365;
export const TYPICAL_TEMPERATURE_SHIFT = 1.5;

export type ProjectionInput = {
  readonly startDay: CalendarDate;
  readonly remainingGdd: number;
  readonly weather: SiteWeather;
  readonly profile: DegreeDayProfile;
  readonly until?: CalendarDate | undefined;
};

type ForecastRun =
  | { readonly reachedAt: CalendarDate }
  | { readonly sum: number; readonly continueFrom: CalendarDate };

type TypicalRun = {
  readonly typical: TypicalTemperatures;
  readonly from: CalendarDate;
  readonly limit: CalendarDate;
  readonly carried: number;
  readonly remainingGdd: number;
  readonly profile: DegreeDayProfile;
};

const shifted = (
  { min, max }: DayTemperatures,
  shift: number
): DayTemperatures => ({
  min: min + shift,
  max: max + shift
});

const notAfter = (day: CalendarDate, limit: CalendarDate): boolean =>
  !limit.isBefore(day);

const runForecast = (
  { startDay, remainingGdd, weather, profile }: ProjectionInput,
  limit: CalendarDate
): ForecastRun => {
  let sum = 0;
  let continueFrom = startDay;

  for (const { day, ...temperatures } of weather.forecast) {
    if (day.isBefore(startDay) || !notAfter(day, limit)) continue;
    sum += dailyDegreeDays(temperatures, profile);
    if (sum >= remainingGdd) return { reachedAt: day };
    continueFrom = day.addDays(1);
  }

  return { sum, continueFrom };
};

const runTypical = (
  run: TypicalRun,
  shift: number
): CalendarDate | undefined => {
  let sum = run.carried;

  for (let day = run.from; notAfter(day, run.limit); day = day.addDays(1)) {
    sum += dailyDegreeDays(shifted(run.typical.on(day), shift), run.profile);
    if (sum >= run.remainingGdd) return day;
  }

  return undefined;
};

const limitOf = ({ startDay, until }: ProjectionInput): CalendarDate => {
  const horizon = startDay.addDays(PROJECTION_HORIZON_DAYS);
  return until?.isBefore(horizon) ? until : horizon;
};

const unavailable = (
  reason: ProjectionUnavailableReason
): DegreeDayProjection => ({ kind: 'unavailable', reason });

const typicalRange = (run: TypicalRun): DegreeDayProjection => {
  const earliestAt = runTypical(run, TYPICAL_TEMPERATURE_SHIFT);

  if (earliestAt === undefined) {
    return unavailable(ProjectionUnavailableReason.notReachedWithinYear);
  }

  const latestAt = runTypical(run, -TYPICAL_TEMPERATURE_SHIFT);

  return latestAt === undefined
    ? { kind: 'typicalRange', earliestAt, latestAfter: run.limit }
    : { kind: 'typicalRange', earliestAt, latestAt };
};

export const DegreeDayProjector = {
  project(input: ProjectionInput): DegreeDayProjection {
    const limit = limitOf(input);
    const forecast = runForecast(input, limit);

    if ('reachedAt' in forecast) {
      return { kind: 'forecast', expectedAt: forecast.reachedAt };
    }

    const { typical } = input.weather;

    if (typical === undefined) {
      return unavailable(
        ProjectionUnavailableReason.typicalTemperaturesUnavailable
      );
    }

    return typicalRange({
      typical,
      from: forecast.continueFrom,
      limit,
      carried: forecast.sum,
      remainingGdd: input.remainingGdd,
      profile: input.profile
    });
  }
};
