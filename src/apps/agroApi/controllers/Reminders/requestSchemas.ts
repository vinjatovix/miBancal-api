import { z } from 'zod';

import { LOCATION_PERMISSIONS } from '../../../../Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import { REMINDER_SCOPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderScope.js';
import { REMINDER_STATUSES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderStatus.js';
import { REMINDER_TYPES } from '../../../../Contexts/Agro/Reminders/domain/entities/types/ReminderType.js';
import { DISMISSAL_REASON_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/DismissalReason.js';
import { REMINDER_NOTES_MAX_LENGTH } from '../../../../Contexts/Agro/Reminders/domain/value-objects/ReminderNotes.js';
import { MAX_CROP_SET } from '../../../../Contexts/Agro/shared/domain/cropSet.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { anomalySlugSchema } from '../../shared/anomalySlugSchema.js';
import {
  dayRangeField,
  enumField,
  exactField,
  identifierField,
  listField,
  listQuerySchema,
  uuidItem
} from '../../shared/listQuerySchema.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';
import {
  fertilizationDetailsSchema,
  harvestDetailsSchema,
  mulchingDetailsSchema,
  pruningDetailsSchema,
  soilPreparationDetailsSchema,
  treatmentDetailsSchema,
  wateringDetailsSchema
} from '../CultivationLogEntries/detailSchemas.js';

export const MAX_HARVESTED_SPECIES = 50;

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

const flagRepeats = (ids: string[], context: z.RefinementCtx): void => {
  const seen = new Set<string>();

  ids.forEach((id, index) => {
    if (seen.has(id)) {
      context.addIssue({
        code: 'custom',
        message: 'is repeated',
        path: [index]
      });
    }
    seen.add(id);
  });
};

const cropSetSchema = z
  .array(z.uuid())
  .min(1)
  .max(MAX_CROP_SET)
  .superRefine(flagRepeats);

const createReminderBody = z
  .object({
    id: z.uuid(),
    scope: z.enum(REMINDER_SCOPES),
    bedId: z.uuid(),
    plantInstanceIds: cropSetSchema.exactOptional(),
    type: typeSchema,
    scheduledDate: daySchema,
    notes: notesSchema.exactOptional(),
    anomalySlug: anomalySlugSchema.exactOptional()
  })
  .strict()
  .refine(
    (data) =>
      (data.scope === 'crops') === (data.plantInstanceIds !== undefined),
    {
      message:
        'plantInstanceIds is required for a crop reminder and not allowed for a bed reminder',
      path: ['plantInstanceIds']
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
    plantInstanceIds: listField(uuidItem),
    scheduledDate: dayRangeField(),
    anomaly: exactField(anomalySlugSchema),
    permission: enumField(LOCATION_PERMISSIONS)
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

// The bounds of the notes and of the weights are those of the log, and its
// domain checks them.
const workFields = {
  date: daySchema,
  notes: z.string().exactOptional()
};

const speciesHarvestSchema = harvestDetailsSchema.extend({
  plantId: z.uuid()
});

const completeReminderBody = z.discriminatedUnion('type', [
  z.strictObject({
    ...workFields,
    type: z.literal('watering'),
    details: wateringDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('fertilization'),
    details: fertilizationDetailsSchema
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('pruning'),
    details: pruningDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('treatment'),
    details: treatmentDetailsSchema
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('harvest'),
    harvests: z.array(speciesHarvestSchema).min(1).max(MAX_HARVESTED_SPECIES)
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('weeding')
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('mulching'),
    details: mulchingDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('staking')
  }),
  z.strictObject({
    ...workFields,
    type: z.literal('soilPreparation'),
    details: soilPreparationDetailsSchema.exactOptional()
  })
]);

export const completeReminderRequest = {
  params: reminderIdParams,
  body: completeReminderBody
} satisfies RequestSchemas;

export const getReminderCompletionRequest = {
  params: reminderIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const undoReminderCompletionRequest = {
  params: reminderIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const deleteReminderRequest = {
  params: reminderIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;
