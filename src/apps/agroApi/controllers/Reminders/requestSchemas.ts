import { z } from 'zod';

import { REMINDER_SCOPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderScope.js';
import { REMINDER_STATUSES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderStatus.js';
import { REMINDER_TYPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { DISMISSAL_REASON_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { REMINDER_NOTES_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { anomalySlugSchema } from '../../shared/anomalySlugSchema.js';
import {
  dayRangeField,
  enumField,
  exactField,
  identifierField,
  listQuerySchema
} from '../../shared/listQuerySchema.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';

const reminderIdParams = z.object({
  id: z.uuid()
});

const notesSchema = z.string().trim().min(1).max(REMINDER_NOTES_MAX_LENGTH);

const dismissedReasonSchema = z
  .string()
  .trim()
  .min(1)
  .max(DISMISSAL_REASON_MAX_LENGTH);

const typeSchema = z.enum(REMINDER_TYPES);

const daySchema = z.iso.date();

const createReminderBody = z
  .object({
    id: z.uuid(),
    scope: z.enum(REMINDER_SCOPES),
    bedId: z.uuid(),
    plantInstanceId: z.uuid().exactOptional(),
    type: typeSchema,
    scheduledDate: daySchema,
    notes: notesSchema.exactOptional(),
    anomalySlug: anomalySlugSchema.exactOptional()
  })
  .strict()
  .refine(
    (data) =>
      (data.scope === 'instance') === (data.plantInstanceId !== undefined),
    {
      message:
        'plantInstanceId is required for a crop reminder and not allowed for a bed reminder',
      path: ['plantInstanceId']
    }
  )
  .refine(
    (data) => data.anomalySlug === undefined || data.type === 'treatment',
    {
      message: 'anomalySlug is only allowed with type treatment',
      path: ['anomalySlug']
    }
  );

export const createReminderRequest = {
  body: createReminderBody
} satisfies RequestSchemas;

export const getReminderByIdRequest = {
  params: reminderIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

const listRemindersQuery = listQuerySchema({
  filter: {
    status: enumField(REMINDER_STATUSES),
    type: enumField(REMINDER_TYPES),
    bedId: identifierField(),
    plantInstanceId: identifierField(),
    scheduledDate: dayRangeField(),
    anomaly: exactField(anomalySlugSchema)
  },
  sortableKeys: ['scheduledDate']
});

export const listRemindersRequest = {
  query: listRemindersQuery,
  body: emptyBody
} satisfies RequestSchemas;

const updateReminderBody = z
  .object({
    status: z.enum(REMINDER_STATUSES).exactOptional(),
    dismissedReason: dismissedReasonSchema.nullable().exactOptional(),
    scheduledDate: daySchema.exactOptional(),
    type: typeSchema.exactOptional(),
    notes: notesSchema.nullable().exactOptional()
  })
  .strict()
  .refine(
    (data) =>
      typeof data.dismissedReason !== 'string' ||
      data.status === undefined ||
      data.status === 'dismissed',
    {
      message: 'dismissedReason is only allowed with status dismissed',
      path: ['dismissedReason']
    }
  );

export const updateReminderRequest = {
  params: reminderIdParams,
  body: updateReminderBody
} satisfies RequestSchemas;

export const deleteReminderRequest = {
  params: reminderIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;
