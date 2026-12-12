import { z } from 'zod';

import { SEED_LOT_ORIGINS } from '../../../../Contexts/Agro/SeedLots/domain/entities/types/index.js';
import { dateResponseSchema } from '../../shared/responseSchemas.js';

export const seedLotResponseSchema = z.strictObject({
  id: z.uuid(),
  plantId: z.uuid(),
  variety: z.string().min(1).max(100).exactOptional(),
  origin: z.enum(SEED_LOT_ORIGINS),
  supplier: z.string().min(1).max(100).exactOptional(),
  purchasedAt: z.iso.date().exactOptional(),
  harvestedAt: z.iso.date().exactOptional(),
  expiresAt: z.iso.date().exactOptional(),
  season: z.string().min(1).max(50).exactOptional(),
  notes: z.string().max(1000).exactOptional(),
  createdAt: dateResponseSchema,
  updatedAt: dateResponseSchema,
  version: z.number().int().min(0)
});

export type SeedLotResponse = z.input<typeof seedLotResponseSchema>;

const count = z.number().int().min(0);

const germinationCountsShape = {
  sown: count,
  germinated: count,
  notGerminated: count,
  pending: count,
  percentage: z.number().min(0).max(100).exactOptional()
};

const holeGerminationResponseSchema = z.strictObject({
  holeId: z.uuid(),
  sown: count,
  germinated: count
});

const germinationBatchResponseSchema = z.strictObject({
  bedId: z.uuid(),
  sownAt: z.iso.date(),
  ...germinationCountsShape,
  holes: z.array(holeGerminationResponseSchema).exactOptional(),
  withoutHole: z
    .strictObject({ sown: z.number().int().min(1), germinated: count })
    .exactOptional()
});

export const seedLotGerminationRatioResponseSchema = z.strictObject({
  seedLotId: z.uuid(),
  ...germinationCountsShape,
  batches: z.array(germinationBatchResponseSchema)
});
