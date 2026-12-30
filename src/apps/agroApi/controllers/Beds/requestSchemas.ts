import { z } from 'zod';

import { BED_ENVIRONMENTS } from '../../../../Contexts/Agro/Beds/domain/valueObjects/BedEnvironment.js';
import { BED_TYPES } from '../../../../Contexts/Agro/Beds/domain/valueObjects/BedType.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import {
  emptyBody,
  emptyQuery,
  requiredShortTextSchema
} from '../../shared/requestSchemas.js';

// Optional keys use `.exactOptional()` so the parsed body is assignable to the
// Bed DTOs under `exactOptionalPropertyTypes` without casts. The owner comes
// from the session and plant instances change through their own operations:
// neither is accepted here.

const bedIdParams = z.object({
  id: z.uuid()
});

const bedShapeSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('rectangle') }),
  z.strictObject({ kind: z.literal('circle') })
]);

/** A JSON number above zero; numeric strings, `Infinity` and `NaN` rejected. */
const dimensionSchema = z.number().positive();

const createBedBody = z.object({
  id: z.uuid(),
  name: requiredShortTextSchema,
  width: dimensionSchema,
  height: dimensionSchema,
  depth: dimensionSchema,
  shape: bedShapeSchema.exactOptional(),
  locationId: z.uuid(),
  environment: z.enum(BED_ENVIRONMENTS).exactOptional(),
  bedType: z.enum(BED_TYPES).exactOptional()
});

export const createBedRequest = {
  query: emptyQuery,
  body: createBedBody
} satisfies RequestSchemas;

const bedIncludeSchema = z
  .enum([
    'plantInstances',
    'location',
    'plantInstances,location',
    'location,plantInstances'
  ])
  .exactOptional();

const locationIdFilterValue = z.union([
  z.uuid(),
  z.object({
    eq: z.uuid()
  })
]);

const listBedsQuery = z
  .object({
    include: bedIncludeSchema,
    filter: z
      .object({
        locationId: locationIdFilterValue.exactOptional()
      })
      .strict()
      .exactOptional(),
    'filter[locationId]': z.uuid().exactOptional(),
    'filter[locationId][eq]': z.uuid().exactOptional()
  })
  .strict();

export const listBedsRequest = {
  query: listBedsQuery,
  body: emptyBody
} satisfies RequestSchemas;

const getBedByIdQuery = z
  .object({
    include: bedIncludeSchema
  })
  .strict();

export const getBedByIdRequest = {
  params: bedIdParams,
  query: getBedByIdQuery,
  body: emptyBody
} satisfies RequestSchemas;

const positionSchema = z.object({
  x: z.number(),
  y: z.number()
});
const nullablePositionSchema = z.union([positionSchema, z.null()]);
const rotationSchema = z.number().int().min(0).max(359);

// JSON Merge Patch: `{}` accepted (no-op), the version check still applies.
// The required bed fields accept no `null`; the optional environment and
// type do, to clear them.
const updateBedBody = z.object({
  name: requiredShortTextSchema.exactOptional(),
  width: dimensionSchema.exactOptional(),
  height: dimensionSchema.exactOptional(),
  depth: dimensionSchema.exactOptional(),
  shape: bedShapeSchema.exactOptional(),
  // A uuid re-snapshots and relocates to that owned location.
  // Unlinking (null) is prohibited (400). Omitted leaves location unchanged.
  locationId: z.uuid().exactOptional(),
  position: nullablePositionSchema.exactOptional(),
  rotation: rotationSchema.exactOptional(),
  environment: z.enum(BED_ENVIRONMENTS).nullable().exactOptional(),
  bedType: z.enum(BED_TYPES).nullable().exactOptional()
});

export const updateBedRequest = {
  params: bedIdParams,
  query: emptyQuery,
  body: updateBedBody
} satisfies RequestSchemas;

export const deleteBedRequest = {
  params: bedIdParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

const handOverBedBody = z.object({
  locationId: z.uuid(),
  handedOverAt: z.iso.date()
});

export const handOverBedRequest = {
  params: bedIdParams,
  query: emptyQuery,
  body: handOverBedBody
} satisfies RequestSchemas;

const copyItemSchema = z
  .object({
    id: z.uuid(),
    position: z
      .object({
        x: z.number(),
        y: z.number()
      })
      .strict()
  })
  .strict();

const copyBedBody = z
  .object({
    includeCrops: z.boolean(),
    sownHere: z.boolean().exactOptional(),
    copies: z
      .array(copyItemSchema)
      .min(1)
      .max(20)
      .refine(
        (items) => {
          const ids = new Set(items.map((item) => item.id));
          return ids.size === items.length;
        },
        { message: 'Copy IDs must be unique within the request' }
      )
  })
  .strict();

export const copyBedRequest = {
  params: bedIdParams,
  query: emptyQuery,
  body: copyBedBody
} satisfies RequestSchemas;
