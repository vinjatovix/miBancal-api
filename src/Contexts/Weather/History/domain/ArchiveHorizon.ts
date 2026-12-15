import { addCivilDays, toCivilDay } from '../../shared/domain/index.js';

export const ERA5_FINALIZATION_LAG_DAYS = 5;
export const AGRONOMIC_WINDOW_DAYS = 365;
export const CLIMATOLOGY_YEARS = 5;

const LEAP_DAY = '02-29';
const DAY_BEFORE_LEAP_DAY = '02-28';

const sameCalendarDayYearsBefore = (
  civilDay: string,
  years: number
): string => {
  const year = Number(civilDay.slice(0, 4)) - years;
  const monthDay = civilDay.slice(5);
  const existingMonthDay =
    monthDay === LEAP_DAY ? DAY_BEFORE_LEAP_DAY : monthDay;
  return `${String(year).padStart(4, '0')}-${existingMonthDay}`;
};

export class ArchiveHorizon {
  readonly latestFinalized: string;
  readonly fiveYearStart: string;

  private constructor(latestFinalized: string) {
    this.latestFinalized = latestFinalized;
    this.fiveYearStart = addCivilDays(
      sameCalendarDayYearsBefore(latestFinalized, CLIMATOLOGY_YEARS),
      1
    );
  }

  static at(now: Date): ArchiveHorizon {
    return new ArchiveHorizon(
      addCivilDays(toCivilDay(now), -ERA5_FINALIZATION_LAG_DAYS)
    );
  }
}
