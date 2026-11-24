import { InvalidArgumentException } from '../../../Contexts/shared/domain/errors/index.js';

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

const isRealDay = (value: string): boolean => {
  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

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
}
