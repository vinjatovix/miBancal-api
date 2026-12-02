import { z } from 'zod';

import { REMINDER_SCOPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderScope.js';
import { REMINDER_STATUSES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderStatus.js';
import { REMINDER_TYPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { DISMISSAL_REASON_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { REMINDER_NOTES_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import {
  dateResponseSchema,
  metadataResponseSchema
} from '../../shared/responseSchemas.js';

export const reminderResponseSchema = z.strictObject({
  id: z.uuid(),
  userId: z.uuid(),
  scope: z.enum(REMINDER_SCOPES),
  bedId: z.uuid(),
  plantInstanceId: z.uuid().exactOptional(),
  type: z.enum(REMINDER_TYPES),
  scheduledDate: z.iso.date(),
  status: z.enum(REMINDER_STATUSES),
  resolvedAt: dateResponseSchema.exactOptional(),
  dismissedReason: z
    .string()
    .min(1)
    .max(DISMISSAL_REASON_MAX_LENGTH)
    .exactOptional(),
  notes: z.string().min(1).max(REMINDER_NOTES_MAX_LENGTH).exactOptional(),
  metadata: metadataResponseSchema,
  version: z.number().int().min(0)
});

export type ReminderResponse = z.input<typeof reminderResponseSchema>;
