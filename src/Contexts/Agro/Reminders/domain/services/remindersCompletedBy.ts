import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';
import type { Reminder } from '../entities/Reminder.js';
import type { LoggedAction } from '../LoggedAction.js';
import type { ReminderTarget } from '../value-objects/ReminderTarget.js';

export const EARLY_COMPLETION_DAYS = 7;

export type CompletedTarget = {
  target: ReminderTarget;
  /** Never empty. */
  completed: Reminder[];
};

export const isWithinEarlyCompletion = (
  { scheduledDate }: Reminder,
  day: CalendarDate
): boolean => {
  const daysAhead = day.daysUntil(scheduledDate);

  return daysAhead >= 1 && daysAhead <= EARLY_COMPLETION_DAYS;
};

export const byAgendaOrder = (left: Reminder, right: Reminder): number =>
  right.scheduledDate.daysUntil(left.scheduledDate) ||
  left.id.localeCompare(right.id);

const groupedByTarget = (reminders: readonly Reminder[]): Reminder[][] => {
  const groups: Reminder[][] = [];

  for (const reminder of reminders) {
    const group = groups.find(([first]) =>
      first?.target.isSameAs(reminder.target)
    );

    if (group === undefined) groups.push([reminder]);
    else group.push(reminder);
  }

  return groups;
};

const completedAmong = (
  reminders: readonly Reminder[],
  day: CalendarDate,
  isAlreadyServed: (reminder: Reminder) => boolean
): Reminder[] => {
  const due = reminders.filter(
    ({ scheduledDate }) => !day.isBefore(scheduledDate)
  );
  if (due.length > 0) return due;

  return reminders
    .filter(
      (reminder) =>
        isWithinEarlyCompletion(reminder, day) && !isAlreadyServed(reminder)
    )
    .sort(byAgendaOrder)
    .slice(0, 1);
};

export const remindersCompletedBy = (
  { date }: LoggedAction,
  covered: readonly Reminder[],
  isAlreadyServed: (reminder: Reminder) => boolean
): CompletedTarget[] =>
  groupedByTarget(covered).flatMap((reminders) => {
    const completed = completedAmong(reminders, date, isAlreadyServed);
    const [first] = completed;

    return first === undefined ? [] : [{ target: first.target, completed }];
  });
