import { z } from 'zod';

import {
  CropEndReason,
  CropGrowthStatus,
  REMOVAL_REASONS,
  type RemovalReason,
  STAY_END_REASONS
} from '../../../../Contexts/Agro/PlantInstances/domain/entities/types/index.js';
import { NURSERY_NAME_MAX_LENGTH } from '../../../../Contexts/Agro/PlantInstances/domain/value-objects/index.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import {
  dayRangeField,
  enumField,
  identifierField,
  includeSchema,
  listQuerySchema,
  readQuerySchema
} from '../../shared/listQuerySchema.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';

// A one-row staggered line of closely spaced crops along a 6 m bed already
// passes 200 items; the limit keeps a whole drafted layout in one request.
export const MAX_CROP_BATCH_ITEMS = 1000;

// The history is paged in memory after reading every candidate crop, so each
// page costs a full read; clients read a whole rotation window at once.
export const MAX_CROP_HISTORY_PAGE_SIZE = 500;

export const plantInstanceIdParams = z.object({
  id: z.uuid()
});

const coordinatesSchema = z.object({
  x: z.number().min(0),
  y: z.number().min(0)
});

const cropGrowthStatusSchema = z.enum(CropGrowthStatus);

const nurserySchema = z.string().trim().min(1).max(NURSERY_NAME_MAX_LENGTH);

const boughtSeedlingPlacementSchema = z.object({
  plantedAt: z.iso.date(),
  sownAtEstimated: z.boolean().exactOptional(),
  nursery: nurserySchema.exactOptional()
});

const boughtSeedlingChangeSchema = z
  .object({
    plantedAt: z.iso.date().exactOptional(),
    sownAtEstimated: z.boolean().exactOptional(),
    nursery: nurserySchema.nullable().exactOptional()
  })
  .nullable();

// A hole groups the seeds sown together, so it is fixed once they are sown.
const holeIdFixedAfterSowing = z
  .never({ error: 'cannot be changed after sowing' })
  .exactOptional();

const seedSourceOnSowing = {
  sownHere: z.boolean().exactOptional(),
  seedLotId: z.uuid().exactOptional(),
  holeId: z.uuid().exactOptional()
};

const seedingChanges = {
  sownHere: z.boolean().exactOptional(),
  seedLotId: z.uuid().nullable().exactOptional(),
  holeId: holeIdFixedAfterSowing,
  germinatedAt: z.iso.date().nullable().exactOptional()
};

export const placePlantInstanceBody = z.object({
  id: z.uuid(),
  bedId: z.uuid(),
  plantId: z.uuid(),
  position: coordinatesSchema.exactOptional(),
  growthStatus: cropGrowthStatusSchema.exactOptional(),
  sownAt: z.iso.date(),
  boughtSeedling: boughtSeedlingPlacementSchema.exactOptional(),
  ...seedSourceOnSowing,
  variety: z.string().min(1).max(100).exactOptional(),
  notes: z.string().max(1000).exactOptional()
});

export const placePlantInstanceRequest = {
  query: emptyQuery,
  body: placePlantInstanceBody
} satisfies RequestSchemas;

export const updatePlantInstanceBody = z.object({
  position: coordinatesSchema.exactOptional(),
  growthStatus: cropGrowthStatusSchema.exactOptional(),
  sownAt: z.iso.date().exactOptional(),
  boughtSeedling: boughtSeedlingChangeSchema.exactOptional(),
  ...seedingChanges,
  variety: z.string().min(1).max(100).nullable().exactOptional(),
  notes: z.string().max(1000).nullable().exactOptional()
});

export const updatePlantInstanceRequest = {
  params: plantInstanceIdParams,
  query: emptyQuery,
  body: updatePlantInstanceBody
} satisfies RequestSchemas;

export const plantInstanceIncludeSchema = includeSchema(['thermalProgress']);

export const getPlantInstanceByIdRequest = {
  params: plantInstanceIdParams,
  query: readQuerySchema({ include: plantInstanceIncludeSchema }),
  body: emptyBody
} satisfies RequestSchemas;

const cropEndingShape = {
  reason: z.enum(REMOVAL_REASONS),
  endedAt: z.iso.date().exactOptional()
};

// A crop placed by mistake or that never sprouted did not grow, so no day ends
// it.
const hasNoEndDayOnPresenceEnd = ({
  reason,
  endedAt
}: {
  reason: RemovalReason;
  endedAt?: string;
}): boolean =>
  reason === CropEndReason.HARVESTED ||
  reason === CropEndReason.DEAD ||
  reason === CropEndReason.THINNED ||
  endedAt === undefined;

const NO_END_DAY_ON_PRESENCE_END = {
  message: 'must only be sent with the reason harvested, dead or thinned',
  path: ['endedAt']
};

export const deletePlantInstanceQuery = z
  .object(cropEndingShape)
  .refine(hasNoEndDayOnPresenceEnd, NO_END_DAY_ON_PRESENCE_END);

export const deletePlantInstanceRequest = {
  params: plantInstanceIdParams,
  query: deletePlantInstanceQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const listPlantInstancesQuery = listQuerySchema({
  filter: { bedId: identifierField(), plantId: identifierField() },
  sortableKeys: ['sownAt'],
  include: plantInstanceIncludeSchema
});

export const listPlantInstancesRequest = {
  query: listPlantInstancesQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const listCropHistoryQuery = listQuerySchema({
  filter: {
    bedId: identifierField(),
    occupiedOn: dayRangeField(),
    endReason: enumField(STAY_END_REASONS)
  },
  sortableKeys: ['endedAt'],
  maxPageSize: MAX_CROP_HISTORY_PAGE_SIZE
}).refine((query) => query.filter?.bedId !== undefined, {
  message: 'Required',
  path: ['filter', 'bedId']
});

export const listCropHistoryRequest = {
  query: listCropHistoryQuery,
  body: emptyBody
} satisfies RequestSchemas;

const hasUniqueIds = (items: Array<{ id: string }>): boolean =>
  new Set(items.map((item) => item.id)).size === items.length;

export const batchPlacePlantInstanceItemSchema = z.object({
  id: z.uuid(),
  plantId: z.uuid(),
  position: coordinatesSchema.exactOptional(),
  growthStatus: cropGrowthStatusSchema.exactOptional(),
  sownAt: z.iso.date(),
  boughtSeedling: boughtSeedlingPlacementSchema.exactOptional(),
  ...seedSourceOnSowing,
  variety: z.string().min(1).max(100).nullable().exactOptional(),
  notes: z.string().max(1000).nullable().exactOptional()
});

export const batchPlacePlantInstancesBody = z.object({
  bedId: z.uuid(),
  items: z
    .array(batchPlacePlantInstanceItemSchema)
    .min(1)
    .max(MAX_CROP_BATCH_ITEMS)
    .refine(hasUniqueIds, {
      message: 'Duplicate item IDs within batch'
    })
});

export const batchPlacePlantInstancesRequest = {
  query: emptyQuery,
  body: batchPlacePlantInstancesBody
} satisfies RequestSchemas;

export const batchUpdatePlantInstanceItemSchema = z.object({
  id: z.uuid(),
  version: z.number().int().min(0),
  position: coordinatesSchema.exactOptional(),
  growthStatus: cropGrowthStatusSchema.exactOptional(),
  sownAt: z.iso.date().exactOptional(),
  boughtSeedling: boughtSeedlingChangeSchema.exactOptional(),
  ...seedingChanges,
  variety: z.string().min(1).max(100).nullable().exactOptional(),
  notes: z.string().max(1000).nullable().exactOptional()
});

export const batchUpdatePlantInstancesBody = z.object({
  items: z
    .array(batchUpdatePlantInstanceItemSchema)
    .min(1)
    .max(MAX_CROP_BATCH_ITEMS)
    .refine(hasUniqueIds, {
      message: 'Duplicate item IDs within batch'
    })
});

export const batchUpdatePlantInstancesRequest = {
  query: emptyQuery,
  body: batchUpdatePlantInstancesBody
} satisfies RequestSchemas;

export const batchRemovePlantInstanceItemSchema = z
  .object({
    id: z.uuid(),
    version: z.number().int().min(0),
    ...cropEndingShape
  })
  .refine(hasNoEndDayOnPresenceEnd, NO_END_DAY_ON_PRESENCE_END);

export const batchRemovePlantInstancesBody = z.object({
  items: z
    .array(batchRemovePlantInstanceItemSchema)
    .min(1)
    .max(MAX_CROP_BATCH_ITEMS)
    .refine(hasUniqueIds, {
      message: 'Duplicate item IDs within batch'
    })
});

export const batchRemovePlantInstancesRequest = {
  query: emptyQuery,
  body: batchRemovePlantInstancesBody
} satisfies RequestSchemas;

export const relocatedCropItemSchema = z.object({
  id: z.uuid(),
  version: z.number().int().min(0),
  bedId: z.uuid(),
  position: coordinatesSchema.exactOptional()
});

const relocatedCropItems = z
  .array(relocatedCropItemSchema)
  .min(1)
  .max(MAX_CROP_BATCH_ITEMS)
  .refine(hasUniqueIds, {
    message: 'Duplicate item IDs within batch'
  });

export const transplantPlantInstancesBody = z.object({
  transplantedAt: z.iso.date(),
  items: relocatedCropItems
});

export const transplantPlantInstancesRequest = {
  query: emptyQuery,
  body: transplantPlantInstancesBody
} satisfies RequestSchemas;

export const handOverPlantInstancesBody = z.object({
  handedOverAt: z.iso.date(),
  items: relocatedCropItems
});

export const handOverPlantInstancesRequest = {
  query: emptyQuery,
  body: handOverPlantInstancesBody
} satisfies RequestSchemas;
