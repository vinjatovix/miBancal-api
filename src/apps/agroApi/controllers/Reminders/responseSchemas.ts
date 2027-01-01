import { z } from 'zod';

import { LOCATION_PERMISSIONS } from '../../../../Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import { COMPLETION_UNDO_STATES } from '../../../../Contexts/Agro/Reminders/application/useCases/GetReminderCompletion.js';
import { REMINDER_ORIGINS } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderOrigin.js';
import { REMINDER_SCOPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderScope.js';
import { REMINDER_STATUSES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderStatus.js';
import { REMINDER_TYPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { RESOLUTION_CODES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ResolutionCode.js';
import { DISMISSAL_REASON_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { OUTLOOK_ENTRIES } from '../../../../Contexts/Agro/Reminders/domain/value-objects/ReminderCause.js';
import { DEFERRAL_REASONS } from '../../../../Contexts/Agro/Reminders/domain/value-objects/ReminderDeferral.js';
import { REMINDER_NOTES_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import { anomalySlugSchema } from '../../shared/anomalySlugSchema.js';
import {
  dateResponseSchema,
  metadataResponseSchema
} from '../../shared/responseSchemas.js';
import { cultivationLogEntryResponseSchema } from '../CultivationLogEntries/responseSchemas.js';
import { MAX_HARVESTED_SPECIES } from './requestSchemas.js';

const causeResponseSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('anomalyRisk'),
    outlookEntry: z.enum(OUTLOOK_ENTRIES)
  }),
  z.strictObject({
    kind: z.literal('followUp'),
    previousReminderId: z.uuid()
  })
]);

const deferralResponseSchema = z.strictObject({
  originalDate: z.iso.date(),
  reason: z.enum(DEFERRAL_REASONS)
});

export const reminderResponseSchema = z.strictObject({
  id: z.uuid(),
  userId: z.uuid(),
  scope: z.enum(REMINDER_SCOPES),
  bedId: z.uuid(),
  plantInstanceIds: z.array(z.uuid()).min(1).exactOptional(),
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
  origin: z.enum(REMINDER_ORIGINS),
  anomalySlug: anomalySlugSchema.exactOptional(),
  cause: causeResponseSchema.exactOptional(),
  deferral: deferralResponseSchema.exactOptional(),
  resolutionCode: z.enum(RESOLUTION_CODES).exactOptional(),
  metadata: metadataResponseSchema,
  version: z.number().int().min(0)
});

export type ReminderResponse = z.input<typeof reminderResponseSchema>;

export const listedReminderResponseSchema = reminderResponseSchema.extend({
  permission: z.enum(LOCATION_PERMISSIONS),
  locationId: z.uuid().exactOptional()
});

export type ListedReminderResponse = z.input<
  typeof listedReminderResponseSchema
>;

export const completedReminderResponseSchema = z.strictObject({
  reminder: reminderResponseSchema,
  entries: z
    .array(cultivationLogEntryResponseSchema)
    .min(1)
    .max(MAX_HARVESTED_SPECIES),
  nextReminders: z.array(reminderResponseSchema)
});

export const reminderCompletionResponseSchema = z.strictObject({
  undo: z.enum(COMPLETION_UNDO_STATES),
  entries: z.array(cultivationLogEntryResponseSchema).max(MAX_HARVESTED_SPECIES)
});
