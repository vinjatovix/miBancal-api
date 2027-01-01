import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { LoggedAction } from '../LoggedAction.js';

export type LaterWork = {
  action: LoggedAction;
  reacted: boolean;
};

/**
 * Completing a reminder closes the one that the later work planned, so it must
 * plan again. An entry by hand leaves that one pending, so it must not.
 */
export const LaterWorkRule = {
  STOPS_ONCE_REACTED: 'stopsOnceReacted',
  COUNTS_FROM_LATEST: 'countsFromLatest'
} as const;

export type LaterWorkRule = (typeof LaterWorkRule)[keyof typeof LaterWorkRule];

export const latestWorkDay = (
  { date }: LoggedAction,
  laterWork: readonly LoggedAction[]
): CalendarDate =>
  laterWork.reduce(
    (latest, action) => (latest.isBefore(action.date) ? action.date : latest),
    date
  );

/**
 * Day to count the next reminder from. Later work not yet reacted to gives it,
 * because that work will find nothing left to complete. Nothing is planned
 * once the system reacted to later work: the agenda never goes back.
 */
export const followUpDay = (
  work: LoggedAction,
  laterWork: readonly LaterWork[]
): CalendarDate | undefined =>
  laterWork.some(({ reacted }) => reacted)
    ? undefined
    : latestWorkDay(
        work,
        laterWork.map(({ action }) => action)
      );
