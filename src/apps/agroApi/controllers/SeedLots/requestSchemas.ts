import { z } from 'zod';

import { SEED_LOT_ORIGINS } from '../../../../Contexts/Agro/SeedLots/domain/entities/types/index.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import {
  identifierField,
  includeSchema,
  listQuerySchema,
  readQuerySchema,
  singleIdentifierField
} from '../../shared/listQuerySchema.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';

const seedLotIdParams = z.object({
  id: z.uuid()
});

const originSchema = z.enum(SEED_LOT_ORIGINS);
const varietySchema = z.string().trim().min(1).max(100);
const supplierSchema = z.string().trim().min(1).max(100);
const seasonSchema = z.string().trim().min(1).max(50);
const notesSchema = z.string().trim().max(1000);
const daySchema = z.iso.date();

// Any quantity key (`quantity`, `remainingQuantity`…) is an unknown field: the
// validation step makes every body strict.
const createSeedLotBody = z.object({
  id: z.uuid(),
  plantId: z.uuid(),
  variety: varietySchema.exactOptional(),
  origin: originSchema,
  supplier: supplierSchema.exactOptional(),
  purchasedAt: daySchema.exactOptional(),
  harvestedAt: daySchema.exactOptional(),
  expiresAt: daySchema.exactOptional(),
  season: seasonSchema.exactOptional(),
  notes: notesSchema.exactOptional()
});

export const createSeedLotRequest = {
  query: emptyQuery,
  body: createSeedLotBody
} satisfies RequestSchemas;

// JSON Merge Patch: an absent field is kept, `null` clears it. `plantId` is
// not a key, so sending it is refused as an unknown field.
const updateSeedLotBody = z.object({
  variety: varietySchema.nullable().exactOptional(),
  origin: originSchema.exactOptional(),
  supplier: supplierSchema.nullable().exactOptional(),
  purchasedAt: daySchema.nullable().exactOptional(),
  harvestedAt: daySchema.nullable().exactOptional(),
  expiresAt: daySchema.nullable().exactOptional(),
  season: seasonSchema.nullable().exactOptional(),
  notes: notesSchema.nullable().exactOptional()
});

export const updateSeedLotRequest = {
  params: seedLotIdParams,
  query: emptyQuery,
  body: updateSeedLotBody
} satisfies RequestSchemas;

export const getSeedLotByIdRequest = {
  params: seedLotIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const deleteSeedLotRequest = {
  params: seedLotIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

const listSeedLotsQuery = listQuerySchema({
  filter: { plantId: identifierField(), locationId: singleIdentifierField() },
  sortableKeys: ['createdAt']
});

export const listSeedLotsRequest = {
  query: listSeedLotsQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const getSeedLotGerminationRatioRequest = {
  params: seedLotIdParams,
  query: readQuerySchema({ include: includeSchema(['holes']) }),
  body: emptyBody
} satisfies RequestSchemas;
