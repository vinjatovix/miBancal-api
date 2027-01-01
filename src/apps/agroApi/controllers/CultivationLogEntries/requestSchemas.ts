import { z } from 'zod';

import {
  CULTIVATION_LOG_SCOPES,
  CULTIVATION_LOG_TYPES,
  DEFAULT_LOG_DIRECTION
} from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { LOCATION_PERMISSIONS } from '../../../../Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import {
  booleanItem,
  cursorPaginationSchema,
  dayRangeField,
  enumField,
  identifierField,
  listQuerySchema
} from '../../shared/listQuerySchema.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';
import {
  fertilizationDetailsSchema,
  harvestDetailsSchema,
  mulchingDetailsSchema,
  pruningDetailsSchema,
  recoveryDetailsSchema,
  soilPreparationDetailsSchema,
  transplantDetailsSchema,
  treatmentDetailsSchema,
  wateringDetailsSchema
} from './detailSchemas.js';
import { logCursorSchema } from './logCursor.js';

const entryIdParams = z.object({
  id: z.uuid()
});

// Which of these a scope or a type needs is a rule of the log, so the domain
// answers for it.
const reportedFields = {
  id: z.uuid(),
  scope: z.enum(CULTIVATION_LOG_SCOPES),
  bedId: z.uuid().exactOptional(),
  plantInstanceId: z.uuid().exactOptional(),
  plantInstanceIds: z.array(z.uuid()).exactOptional(),
  plantId: z.uuid().exactOptional(),
  date: z.iso.date(),
  notes: z.string().exactOptional()
};

const recordCultivationLogEntryBody = z.discriminatedUnion('type', [
  z.strictObject({
    ...reportedFields,
    type: z.literal('watering'),
    details: wateringDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('fertilization'),
    details: fertilizationDetailsSchema
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('pruning'),
    details: pruningDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('harvest'),
    details: harvestDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('treatment'),
    details: treatmentDetailsSchema
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('transplant'),
    details: transplantDetailsSchema
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('recovery'),
    details: recoveryDetailsSchema
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('weeding')
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('mulching'),
    details: mulchingDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('staking')
  }),
  z.strictObject({
    ...reportedFields,
    type: z.literal('soilPreparation'),
    details: soilPreparationDetailsSchema.exactOptional()
  })
]);

export const recordCultivationLogEntryRequest = {
  body: recordCultivationLogEntryBody
} satisfies RequestSchemas;

const listCultivationLogEntriesQuery = listQuerySchema({
  filter: {
    type: enumField(CULTIVATION_LOG_TYPES),
    scope: enumField(CULTIVATION_LOG_SCOPES),
    bedId: identifierField(),
    plantInstanceId: identifierField(),
    date: dayRangeField(),
    permission: enumField(LOCATION_PERMISSIONS)
  },
  sortableKeys: ['date'],
  pagination: cursorPaginationSchema(logCursorSchema)
}).superRefine(({ sort, pagination: { cursor } }, context) => {
  const direction = sort?.date ?? DEFAULT_LOG_DIRECTION;

  if (cursor !== undefined && cursor.direction !== direction) {
    context.addIssue({
      code: 'custom',
      message: `Belongs to a listing sorted by date ${cursor.direction}`,
      path: ['pagination', 'cursor']
    });
  }
});

export const listCultivationLogEntriesRequest = {
  query: listCultivationLogEntriesQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const getCultivationLogEntryByIdRequest = {
  params: entryIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const deleteCultivationLogEntryRequest = {
  params: entryIdParams,
  query: z.object({ reopenReminders: booleanItem.exactOptional() }),
  body: emptyBody
} satisfies RequestSchemas;

export const previewEntryDeletionRequest = {
  params: entryIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;
