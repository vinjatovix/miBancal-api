const MS_PER_DAY = 86_400_000;

const startOf = (civilDay: string): number =>
  Date.parse(`${civilDay}T00:00:00.000Z`);

export const toCivilDay = (date: Date): string =>
  date.toISOString().slice(0, 10);

const dayInZone = (now: Date, timezone: string): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  } catch (error) {
    if (error instanceof RangeError) {
      return toCivilDay(now);
    }
    throw error;
  }
};

export const civilDayIn = (now: Date, timezone?: string): string =>
  timezone === undefined ? toCivilDay(now) : dayInZone(now, timezone);

export const addCivilDays = (civilDay: string, delta: number): string =>
  toCivilDay(new Date(startOf(civilDay) + delta * MS_PER_DAY));

export const civilDaysInclusive = (from: string, to: string): number =>
  Math.round((startOf(to) - startOf(from)) / MS_PER_DAY) + 1;
