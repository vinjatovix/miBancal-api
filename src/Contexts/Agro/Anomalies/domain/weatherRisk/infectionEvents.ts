import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type {
  EventTiming,
  InfectionEvent,
  WeatherRiskDay
} from './types/index.js';

type MetRun = {
  readonly firstDay: CalendarDate;
  readonly lastDay: CalendarDate;
  readonly length: number;
};

const startRun = (day: CalendarDate): MetRun => ({
  firstDay: day,
  lastDay: day,
  length: 1
});

const extendRun = (run: MetRun, day: CalendarDate): MetRun => ({
  ...run,
  lastDay: day,
  length: run.length + 1
});

const metRuns = (days: readonly WeatherRiskDay[]): MetRun[] => {
  const runs: MetRun[] = [];
  let open: MetRun | undefined;

  for (const { date, infection } of days) {
    if (infection === 'met') {
      open = open === undefined ? startRun(date) : extendRun(open, date);
    } else if (open !== undefined) {
      runs.push(open);
      open = undefined;
    }
  }

  return open === undefined ? runs : [...runs, open];
};

const timingOf = (
  { firstDay, lastDay }: MetRun,
  today: CalendarDate
): EventTiming => {
  if (lastDay.isBefore(today)) return 'ended';
  if (today.isBefore(firstDay)) return 'expected';
  return 'underWay';
};

export const infectionEvents = (
  days: readonly WeatherRiskDay[],
  consecutiveDays: number,
  today: CalendarDate
): InfectionEvent[] =>
  metRuns(days)
    .filter(({ length }) => length >= consecutiveDays)
    .map((run) => ({
      firstDay: run.firstDay,
      requirementMetOn: run.firstDay.addDays(consecutiveDays - 1),
      lastDay: run.lastDay,
      timing: timingOf(run, today)
    }));
