import { InvalidDateRangeError } from './errors/index.js';

export const DEFAULT_WEATHER_HISTORY_MAX_RANGE_DAYS = 366;

const CIVIL_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

type DateRangeInput = {
  from: string;
  to: string;
  maxRangeDays?: number;
  today?: string;
};

const currentCivilDay = (): string => new Date().toISOString().slice(0, 10);

const parseCivilDay = (value: string, label: string): number => {
  if (!CIVIL_DAY_PATTERN.test(value)) {
    throw new InvalidDateRangeError(`<${label}> must be a YYYY-MM-DD date`);
  }
  const millis = Date.parse(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(millis) ||
    new Date(millis).toISOString().slice(0, 10) !== value
  ) {
    throw new InvalidDateRangeError(`<${label}> is not a valid calendar date`);
  }
  return millis;
};

export class DateRange {
  private constructor(
    readonly from: string,
    readonly to: string
  ) {}

  static create({
    from,
    to,
    maxRangeDays = DEFAULT_WEATHER_HISTORY_MAX_RANGE_DAYS,
    today = currentCivilDay()
  }: DateRangeInput): DateRange {
    const fromMillis = parseCivilDay(from, 'from');
    const toMillis = parseCivilDay(to, 'to');
    const todayMillis = parseCivilDay(today, 'today');

    if (fromMillis > toMillis) {
      throw new InvalidDateRangeError('<from> must not be after <to>');
    }
    if (toMillis > todayMillis) {
      throw new InvalidDateRangeError('<to> must not be in the future');
    }

    const spanDays = (toMillis - fromMillis) / MS_PER_DAY;
    if (spanDays > maxRangeDays) {
      throw new InvalidDateRangeError(
        `range span must not exceed ${maxRangeDays} days`
      );
    }

    return new DateRange(from, to);
  }

  eachDay(): string[] {
    const days: string[] = [];
    let cursor = Date.parse(`${this.from}T00:00:00.000Z`);
    const end = Date.parse(`${this.to}T00:00:00.000Z`);
    while (cursor <= end) {
      days.push(new Date(cursor).toISOString().slice(0, 10));
      cursor += MS_PER_DAY;
    }
    return days;
  }

  toPrimitives(): { from: string; to: string } {
    return { from: this.from, to: this.to };
  }
}
