export const CALENDAR_POSITIONS = 366;
export const CLIMATOLOGY_SMOOTHING_DAYS = 7;

export type CalendarDay = {
  month: number;
  day: number;
};

const MS_PER_DAY = 86_400_000;
const LEAP_YEAR = 2000;
const FIRST_OF_LEAP_YEAR = Date.UTC(LEAP_YEAR, 0, 1);

export const calendarPosition = (month: number, day: number): number =>
  (Date.UTC(LEAP_YEAR, month - 1, day) - FIRST_OF_LEAP_YEAR) / MS_PER_DAY + 1;

export const positionOf = (civilDay: string): number =>
  calendarPosition(Number(civilDay.slice(5, 7)), Number(civilDay.slice(8, 10)));

export const calendarDayAt = (position: number): CalendarDay => {
  const date = new Date(Date.UTC(LEAP_YEAR, 0, position));
  return { month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};
