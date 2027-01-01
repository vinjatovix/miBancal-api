import type { CultivationLogEntry } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/CultivationLogEntry.js';
import type { CompletedReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/CompleteReminder.js';
import type {
  CompletionUndoState,
  ReminderCompletion
} from '../../../../Contexts/Agro/Reminders/application/useCases/GetReminderCompletion.js';
import type { ListedReminder } from '../../../../Contexts/Agro/Reminders/application/useCases/ListUserReminders.js';
import type { Reminder } from '../../../../Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { reminderDomainMapper } from '../../../../Contexts/Agro/Reminders/mappers/reminderDomainMapper.js';
import {
  type CultivationLogEntryResponse,
  toCultivationLogEntryResponse
} from '../CultivationLogEntries/cultivationLogEntryResponse.js';
import type {
  ListedReminderResponse,
  ReminderResponse
} from './responseSchemas.js';

export const toReminderResponse = (reminder: Reminder): ReminderResponse => {
  const {
    notesByOther: _notesByOther,
    recordedEntryIds: _recordedEntryIds,
    resolvedByEntry: _resolvedByEntry,
    changedByPerson: _changedByPerson,
    ...fields
  } = reminderDomainMapper.toPrimitives(reminder);

  return fields;
};

export const toListedReminderResponse = ({
  reminder,
  ...marks
}: ListedReminder): ListedReminderResponse => ({
  ...toReminderResponse(reminder),
  ...marks
});

const toEntryResponses = (
  entries: readonly CultivationLogEntry[]
): CultivationLogEntryResponse[] =>
  entries.map((entry) => toCultivationLogEntryResponse(entry.toPrimitives()));

export type CompletedReminderResponse = {
  reminder: ReminderResponse;
  entries: CultivationLogEntryResponse[];
  nextReminders: ReminderResponse[];
};

export const toCompletedReminderResponse = ({
  reminder,
  entries,
  nextReminders
}: CompletedReminder): CompletedReminderResponse => ({
  reminder: toReminderResponse(reminder),
  entries: toEntryResponses(entries),
  nextReminders: nextReminders.map(toReminderResponse)
});

export type ReminderCompletionResponse = {
  undo: CompletionUndoState;
  entries: CultivationLogEntryResponse[];
};

export const toReminderCompletionResponse = ({
  undo,
  entries
}: ReminderCompletion): ReminderCompletionResponse => ({
  undo,
  entries: toEntryResponses(entries)
});
