import { z } from 'zod';

import type { Reminder } from '../../../../Contexts/Agro/Reminders/domain/entities/Reminder.js';
import { toReminderResponse } from '../Reminders/reminderResponse.js';
import { reminderResponseSchema } from '../Reminders/responseSchemas.js';

// Apart from the schemas of the entries, which those of the reminders import.
export const entryDeletionPreviewResponseSchema = z.strictObject({
  reopenableReminders: z.array(reminderResponseSchema)
});

export type EntryDeletionPreviewResponse = z.input<
  typeof entryDeletionPreviewResponseSchema
>;

export const toEntryDeletionPreviewResponse = (
  reopenable: readonly Reminder[]
): EntryDeletionPreviewResponse => ({
  reopenableReminders: reopenable.map(toReminderResponse)
});
