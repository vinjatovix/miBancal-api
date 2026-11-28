import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import { daysInMonth } from './daysInMonth.js';
import type { EmergenceCountFromPrimitives } from './types/index.js';

export type EmergenceSeason = {
  readonly start: CalendarDate;
  readonly end: CalendarDate;
};

const FIELD = 'emergence.season';
const JANUARY = 1;
const DECEMBER = 12;
const FIRST_MONTH_OF_A_SOUTHERN_SEASON = 7;
const LAST_MONTH_OF_A_SOUTHERN_SEASON = 6;
const MONTHS_BETWEEN_HEMISPHERES = 6;
const MONTHS_PER_YEAR = 12;

const dayOf = (year: number, month: number, day: number): CalendarDate =>
  CalendarDate.of(year, month, day, FIELD);

const calendarYear = (year: number): EmergenceSeason => ({
  start: dayOf(year, JANUARY, 1),
  end: dayOf(year, DECEMBER, 31)
});

const southernSeasonOf = (day: CalendarDate): EmergenceSeason => {
  const startYear =
    day.month >= FIRST_MONTH_OF_A_SOUTHERN_SEASON ? day.year : day.year - 1;

  return {
    start: dayOf(startYear, FIRST_MONTH_OF_A_SOUTHERN_SEASON, 1),
    end: dayOf(startYear + 1, LAST_MONTH_OF_A_SOUTHERN_SEASON, 30)
  };
};

export const seasonContaining = (
  day: CalendarDate,
  hemisphere: Hemisphere
): EmergenceSeason =>
  hemisphere === 'north' ? calendarYear(day.year) : southernSeasonOf(day);

const shiftedSixMonths = (
  season: EmergenceSeason,
  { month, day }: EmergenceCountFromPrimitives
): CalendarDate => {
  const shifted =
    ((month - 1 + MONTHS_BETWEEN_HEMISPHERES) % MONTHS_PER_YEAR) + 1;
  const { year } =
    shifted >= FIRST_MONTH_OF_A_SOUTHERN_SEASON ? season.start : season.end;

  return dayOf(year, shifted, Math.min(day, daysInMonth(year, shifted)));
};

export const countFromIn = (
  season: EmergenceSeason,
  countFrom: EmergenceCountFromPrimitives,
  hemisphere: Hemisphere
): CalendarDate =>
  hemisphere === 'north'
    ? dayOf(season.start.year, countFrom.month, countFrom.day)
    : shiftedSixMonths(season, countFrom);
