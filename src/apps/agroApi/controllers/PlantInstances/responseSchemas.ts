import { z } from 'zod';
import { CropGrowthStatus } from '../../../../Contexts/Agro/PlantInstances/domain/entities/types/index.js';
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
      sownAtEstimated: z.literal(true).exactOptional()
    })
    .exactOptional(),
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
