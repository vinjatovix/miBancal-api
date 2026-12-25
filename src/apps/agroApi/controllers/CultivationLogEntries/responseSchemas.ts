import { z } from 'zod';

import { CULTIVATION_LOG_SCOPES } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { LOG_NOTES_MAX_LENGTH } from '../../../../Contexts/Agro/CultivationLogs/domain/value-objects/ReportedWork.js';
import {
  fertilizationDetailsSchema,
  harvestDetailsSchema,
  pruningDetailsSchema,
  recoveryDetailsSchema,
  transplantDetailsSchema,
  treatmentDetailsSchema,
  wateringDetailsSchema
} from './detailSchemas.js';

export const cropSnapshotResponseSchema = z.strictObject({
  plantInstanceId: z.uuid(),
  plantId: z.string().min(1)
});

const entryFields = {
  id: z.uuid(),
  scope: z.enum(CULTIVATION_LOG_SCOPES),
  bedId: z.uuid(),
  bedName: z.string().min(1).exactOptional(),
  locationId: z.string().min(1).exactOptional(),
  locationName: z.string().min(1).exactOptional(),
  originBedName: z.string().min(1).exactOptional(),
  cropsSnapshot: z.array(cropSnapshotResponseSchema).exactOptional(),
  plantInstanceId: z.uuid().exactOptional(),
  plantId: z.uuid().exactOptional(),
  date: z.iso.date(),
  notes: z.string().min(1).max(LOG_NOTES_MAX_LENGTH).exactOptional(),
  recordedAt: z.iso.datetime()
};

export const cultivationLogEntryResponseSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...entryFields,
    type: z.literal('watering'),
    details: wateringDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...entryFields,
    type: z.literal('fertilization'),
    details: fertilizationDetailsSchema
  }),
  z.strictObject({
    ...entryFields,
    type: z.literal('pruning'),
    details: pruningDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...entryFields,
    type: z.literal('harvest'),
    details: harvestDetailsSchema.exactOptional()
  }),
  z.strictObject({
    ...entryFields,
    type: z.literal('treatment'),
    details: treatmentDetailsSchema
  }),
  z.strictObject({
    ...entryFields,
    type: z.literal('transplant'),
    details: transplantDetailsSchema
  }),
  z.strictObject({
    ...entryFields,
    type: z.literal('recovery'),
    details: recoveryDetailsSchema
  })
]);
