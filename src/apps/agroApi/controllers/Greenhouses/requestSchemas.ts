import { z } from 'zod';

import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { listQuerySchema } from '../../shared/listQuerySchema.js';
import {
  emptyBody,
  emptyQuery,
  requiredShortTextSchema
} from '../../shared/requestSchemas.js';

const collectionParams = z.object({
  locationId: z.uuid()
});

const itemParams = z.object({
  locationId: z.uuid(),
  id: z.uuid()
});

const nameSchema = requiredShortTextSchema.max(100);
const sizeSchema = z.number().positive();
const shapeSchema = z.strictObject({ kind: z.enum(['rectangle']) });
const positionSchema = z.object({ x: z.number(), y: z.number() });
const rotationSchema = z.number().int().min(0).max(359);

const createGreenhouseBody = z.object({
  id: z.uuid(),
  name: nameSchema,
  width: sizeSchema,
  height: sizeSchema,
  shape: shapeSchema.exactOptional(),
  position: positionSchema.nullable().exactOptional(),
  rotation: rotationSchema.exactOptional()
});

export const createGreenhouseRequest = {
  params: collectionParams,
  query: emptyQuery,
  body: createGreenhouseBody
} satisfies RequestSchemas;

// JSON Merge Patch: only `position` can be cleared. `locationId` is not a key,
// so sending it is refused as an unknown field.
const updateGreenhouseBody = z.object({
  name: nameSchema.exactOptional(),
  width: sizeSchema.exactOptional(),
  height: sizeSchema.exactOptional(),
  shape: shapeSchema.exactOptional(),
  position: positionSchema.nullable().exactOptional(),
  rotation: rotationSchema.exactOptional()
});

export const updateGreenhouseRequest = {
  params: itemParams,
  query: emptyQuery,
  body: updateGreenhouseBody
} satisfies RequestSchemas;

export const getGreenhouseRequest = {
  params: itemParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const deleteGreenhouseRequest = {
  params: itemParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

export const listGreenhousesRequest = {
  params: collectionParams,
  query: listQuerySchema({ filter: {}, sortableKeys: ['createdAt'] }),
  body: emptyBody
} satisfies RequestSchemas;
