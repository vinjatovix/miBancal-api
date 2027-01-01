import { z } from 'zod';

import { CULTIVATION_LOG_SCOPES } from '../../../../Contexts/Agro/CultivationLogs/domain/entities/types/index.js';
import { LOG_NOTES_MAX_LENGTH } from '../../../../Contexts/Agro/CultivationLogs/domain/value-objects/ReportedWork.js';
import { LOCATION_PERMISSIONS } from '../../../../Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';
import { MAX_CROP_SET } from '../../../../Contexts/Agro/shared/domain/cropSet.js';
import {
  fertilizationDetailsSchema,
  handoverDetailsSchema,
  harvestDetailsSchema,
  mulchingDetailsSchema,
  pruningDetailsSchema,
  recoveryDetailsSchema,
  seedlingPlantingDetailsSchema,
  shownTransplantDetailsSchema,
  soilPreparationDetailsSchema,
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
  recordedAt: z.iso.datetime(),
  recordedBy: z.string().min(1).exactOptional()
};

const cropSetSchema = z.array(z.uuid()).min(1).max(MAX_CROP_SET);

const setFields = { plantInstanceIds: cropSetSchema.exactOptional() };

const entrySchemaWith = <TFields extends typeof entryFields>(
  fields: TFields
) => {
  const {
    notes: _notes,
    plantInstanceId: _plantInstanceId,
    plantId: _plantId,
    ...automaticFields
  } = fields;
  const automaticSetFields = {
    ...automaticFields,
    scope: z.literal('crops'),
    plantInstanceIds: cropSetSchema
  };

  return z.discriminatedUnion('type', [
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('watering'),
      details: wateringDetailsSchema.exactOptional()
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('fertilization'),
      details: fertilizationDetailsSchema
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('pruning'),
      details: pruningDetailsSchema.exactOptional()
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('harvest'),
      details: harvestDetailsSchema.exactOptional()
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('treatment'),
      details: treatmentDetailsSchema
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      scope: z.enum(['instance', 'crops']),
      type: z.literal('transplant'),
      details: shownTransplantDetailsSchema
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('recovery'),
      details: recoveryDetailsSchema
    }),
    z.strictObject({
      ...fields,
      scope: z.enum(['bed', 'instance']),
      type: z.literal('handover'),
      details: handoverDetailsSchema
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('weeding')
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('mulching'),
      details: mulchingDetailsSchema.exactOptional()
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('staking')
    }),
    z.strictObject({
      ...fields,
      ...setFields,
      type: z.literal('soilPreparation'),
      details: soilPreparationDetailsSchema.exactOptional()
    }),
    z.strictObject({
      ...automaticSetFields,
      type: z.literal('thinning')
    }),
    z.strictObject({
      ...automaticSetFields,
      type: z.literal('prickingOut'),
      details: shownTransplantDetailsSchema
    }),
    z.strictObject({
      ...automaticSetFields,
      type: z.literal('sowing')
    }),
    z.strictObject({
      ...automaticSetFields,
      type: z.literal('seedlingPlanting'),
      details: seedlingPlantingDetailsSchema.exactOptional()
    })
  ]);
};

export const cultivationLogEntryResponseSchema = entrySchemaWith(entryFields);

export const listedCultivationLogEntryResponseSchema = entrySchemaWith({
  ...entryFields,
  permission: z.enum(LOCATION_PERMISSIONS)
});
