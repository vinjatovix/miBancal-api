import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { LoggedAction } from '../LoggedAction.js';

export type LaterWork = {
  action: LoggedAction;
  reacted: boolean;
};

/**
 * Day to count the next reminder from. Later work not yet reacted to gives it,
 * because that work will find nothing left to complete. Nothing is planned
 * once the system reacted to later work: the agenda never goes back.
 */
export const followUpDay = (
  { date }: LoggedAction,
  laterWork: readonly LaterWork[]
): CalendarDate | undefined => {
  if (laterWork.some(({ reacted }) => reacted)) return undefined;

  return laterWork.reduce(
    (latest, { action }) =>
      latest.isBefore(action.date) ? action.date : latest,
    date
  );
};
