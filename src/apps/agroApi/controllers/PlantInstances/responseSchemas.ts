import { z } from 'zod';
import {
  CropGrowthStatus,
  STAY_END_REASONS
} from '../../../../Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { NURSERY_NAME_MAX_LENGTH } from '../../../../Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import { metadataResponseSchema } from '../../shared/responseSchemas.js';

export const coordinatesResponseSchema = z.object({
  x: z.number().min(0),
  y: z.number().min(0)
});

export const transplantRecordResponseSchema = z.strictObject({
  transplantedAt: z.iso.date(),
  fromBedId: z.uuid(),
  fromLocationId: z.uuid().exactOptional(),
  toBedId: z.uuid(),
  toLocationId: z.uuid().exactOptional()
});

export const plantInstanceResponseSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  bedId: z.uuid(),
  plantId: z.uuid(),
  position: coordinatesResponseSchema.exactOptional(),
  growthStatus: z.enum(CropGrowthStatus),
  instanceStatus: z.enum(['active', 'removed']),
  sownAt: z.iso.date(),
  boughtSeedling: z
    .strictObject({
      plantedAt: z.iso.date(),
      sownAtEstimated: z.literal(true).exactOptional(),
      nursery: z.string().min(1).max(NURSERY_NAME_MAX_LENGTH).exactOptional()
    })
    .exactOptional(),
  arrival: z
    .strictObject({
      arrivedAt: z.iso.date(),
      sownAtEstimated: z.literal(true).exactOptional()
    })
    .exactOptional(),
  sownHere: z.literal(true).exactOptional(),
  seedLotId: z.uuid().exactOptional(),
  holeId: z.uuid().exactOptional(),
  germinatedAt: z.iso.date().exactOptional(),
  transplantedAt: z.iso.date().exactOptional(),
  transplants: z.array(transplantRecordResponseSchema).min(1).exactOptional(),
  removedAt: z.iso.datetime().exactOptional(),
  variety: z.string().exactOptional(),
  notes: z.string().exactOptional(),
  metadata: metadataResponseSchema,
  version: z.number().int().min(0)
});

export type PlantInstanceResponse = z.output<
  typeof plantInstanceResponseSchema
>;

export const cropHistoryEntryResponseSchema = z.strictObject({
  plantInstanceId: z.uuid(),
  bedId: z.uuid(),
  plantId: z.uuid(),
  familyId: z.uuid().exactOptional(),
  genus: z.string().exactOptional(),
  spacingCm: z
    .strictObject({ min: z.number(), max: z.number() })
    .exactOptional(),
  position: coordinatesResponseSchema.exactOptional(),
  seedLotId: z.uuid().exactOptional(),
  holeId: z.uuid().exactOptional(),
  sownAt: z.iso.date(),
  enteredAt: z.iso.date(),
  endedAt: z.iso.date().exactOptional(),
  removedAt: z.iso.datetime().exactOptional(),
  endReason: z.enum(STAY_END_REASONS).exactOptional(),
  growthStatus: z.enum(CropGrowthStatus)
});
