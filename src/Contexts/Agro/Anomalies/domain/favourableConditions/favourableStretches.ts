import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type {
  FavourableDay,
  FavourableStretch,
  StretchTiming
} from './types/index.js';

type FavourableRun = {
  readonly firstDay: CalendarDate;
  readonly lastDay: CalendarDate;
  readonly length: number;
};

const startRun = (day: CalendarDate): FavourableRun => ({
  firstDay: day,
  lastDay: day,
  length: 1
});

const extendRun = (run: FavourableRun, day: CalendarDate): FavourableRun => ({
  ...run,
  lastDay: day,
  length: run.length + 1
});

const favourableRuns = (days: readonly FavourableDay[]): FavourableRun[] => {
  const runs: FavourableRun[] = [];
  let open: FavourableRun | undefined;

  for (const { date, state } of days) {
    if (state === 'favourable') {
      open = open === undefined ? startRun(date) : extendRun(open, date);
    } else if (open !== undefined) {
      runs.push(open);
      open = undefined;
    }
  }

  return open === undefined ? runs : [...runs, open];
};

const timingOf = (
  firstDay: CalendarDate,
  lastDay: CalendarDate,
  today: CalendarDate
): StretchTiming => {
  if (lastDay.isBefore(today)) return 'ended';
  if (today.isBefore(firstDay)) return 'expected';
  return 'underWay';
};

export const favourableStretches = (
  days: readonly FavourableDay[],
  consecutiveDays: number,
  today: CalendarDate
): FavourableStretch[] =>
  favourableRuns(days)
    .filter(({ length }) => length >= consecutiveDays)
    .map(({ firstDay, lastDay }) => ({
      firstDay,
      requirementMetOn: firstDay.addDays(consecutiveDays - 1),
      lastDay,
      timing: timingOf(firstDay, lastDay, today)
    }));
