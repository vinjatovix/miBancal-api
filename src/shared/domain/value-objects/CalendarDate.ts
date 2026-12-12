import { InvalidArgumentException } from '../../../Contexts/shared/domain/errors/index.js';

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
// UTC+14 is the furthest-ahead offset in use, so a client's local "today" is
// never later than the UTC day of this many hours from now.
const FURTHEST_AHEAD_OFFSET_HOURS = 14;

const utcMidnightOf = (value: string): number =>
  Date.parse(`${value}T00:00:00.000Z`);

const isRealDay = (value: string): boolean => {
  const parsed = new Date(utcMidnightOf(value));

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

const padded = (part: number, length: number): string =>
  String(part).padStart(length, '0');

export class CalendarDate {
  private constructor(private readonly value: string) {}

  static parse(value: string, field: string): CalendarDate {
    if (!DAY_FORMAT.test(value) || !isRealDay(value)) {
      throw new InvalidArgumentException(
        `${field} must be a real calendar day in YYYY-MM-DD format`,
        { [field]: 'must be a real calendar day in YYYY-MM-DD format' }
      );
    }

    return new CalendarDate(value);
  }

  static of(
    year: number,
    month: number,
    day: number,
    field: string
  ): CalendarDate {
    return CalendarDate.parse(
      `${padded(year, 4)}-${padded(month, 2)}-${padded(day, 2)}`,
      field
    );
  }

  static utcDayOf(instant: Date): CalendarDate {
    return new CalendarDate(instant.toISOString().slice(0, 10));
  }

  static latestDayOnEarth(instant: Date): CalendarDate {
    return CalendarDate.utcDayOf(
      new Date(instant.getTime() + FURTHEST_AHEAD_OFFSET_HOURS * MS_PER_HOUR)
    );
  }

  get year(): number {
    return Number(this.value.slice(0, 4));
  }

  get month(): number {
    return Number(this.value.slice(5, 7));
  }

  toString(): string {
    return this.value;
  }

  equals(other: CalendarDate): boolean {
    return this.value === other.value;
  }

  // Zero-padded YYYY-MM-DD strings sort lexicographically in calendar order.
  isBefore(other: CalendarDate): boolean {
    return this.value < other.value;
  }

  addDays(days: number): CalendarDate {
    const shifted = new Date(utcMidnightOf(this.value) + days * MS_PER_DAY);

    return new CalendarDate(shifted.toISOString().slice(0, 10));
  }

  daysUntil(other: CalendarDate): number {
    return Math.round(
      (utcMidnightOf(other.value) - utcMidnightOf(this.value)) / MS_PER_DAY
    );
  }
}
