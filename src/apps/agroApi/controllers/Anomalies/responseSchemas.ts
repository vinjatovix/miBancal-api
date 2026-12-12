import { z } from 'zod';

import type { AnomalyField } from '../../../../Contexts/Agro/Anomalies/application/queries/index.js';
import {
  EMERGENCE_FLIGHTS_MAX,
  EMERGENCE_POINTS
} from '../../../../Contexts/Agro/Anomalies/domain/emergence/index.js';
import {
  ANOMALY_CATEGORIES,
  REMEDY_PURPOSES
} from '../../../../Contexts/Agro/Anomalies/domain/entities/types/index.js';
import { SUPPORT_RESOURCE_TYPES } from '../../../../Contexts/Agro/shared/domain/supportResource/index.js';
import {
  listSchema,
  longTextSchema,
  REQUEST_LIMITS,
  shortTextSchema
} from '../../shared/requestSchemas.js';
import {
  fieldsetMask,
  metadataResponseSchema,
  requiredLongTextResponseSchema,
  requiredShortTextResponseSchema
} from '../../shared/responseSchemas.js';
import { gardenInputResponseSchema } from '../GardenInputs/responseSchemas.js';

// Output check of the anomaly read path: mirrors the OpenAPI `Anomaly` schema.
// `z.object` strips unknown keys at any depth; a missing or mistyped contract
// field fails. Nothing here transforms a value (no trimming).

const textListSchema = listSchema(longTextSchema);

/** Absolute `http(s)` URL of a support resource. */
const resourceUrlSchema = z
  .string()
  .max(REQUEST_LIMITS.url)
  .regex(/^https?:\/\//);

/** The shared support-resource shape as returned (image not required here). */
const supportResourceResponseSchema = z.object({
  type: z.enum(SUPPORT_RESOURCE_TYPES),
  url: resourceUrlSchema,
  title: shortTextSchema.exactOptional(),
  source: shortTextSchema.exactOptional(),
  tags: listSchema(shortTextSchema).exactOptional()
});

/** A kebab-case anomaly slug (differential-diagnosis pointer). */
const slugResponseSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

const remedySummaryResponseSchema = gardenInputResponseSchema.pick({
  id: true,
  slug: true,
  name: true,
  category: true,
  actions: true
});

const anomalyRemedyResponseSchema = z.object({
  input: z.union([slugResponseSchema, remedySummaryResponseSchema]),
  purposes: listSchema(z.enum(REMEDY_PURPOSES)).exactOptional(),
  resources: listSchema(supportResourceResponseSchema).exactOptional()
});

const emergenceThresholdResponseSchema = z.object({
  point: z.enum(EMERGENCE_POINTS),
  degreeDays: z.number().positive(),
  approximate: z.boolean().exactOptional(),
  description: requiredLongTextResponseSchema.exactOptional()
});

const emergenceFlightResponseSchema = z.object({
  thresholds: z
    .array(emergenceThresholdResponseSchema)
    .min(1)
    .max(EMERGENCE_POINTS.length)
});

const emergenceResponseSchema = z.object({
  baseTemperature: z.number(),
  upperCutoff: z.number().exactOptional(),
  countFrom: z.object({
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31)
  }),
  flights: z
    .array(emergenceFlightResponseSchema)
    .min(1)
    .max(EMERGENCE_FLIGHTS_MAX),
  sources: listSchema(requiredLongTextResponseSchema).exactOptional()
});

const meanTemperatureBandResponseSchema = z
  .object({
    min: z.number().exactOptional(),
    max: z.number().exactOptional()
  })
  .refine(({ min, max }) => min !== undefined || max !== undefined);

const riskSeasonResponseSchema = z.object({
  months: z.array(z.number().int().min(1).max(12)).min(1).max(12),
  meanTemperature: meanTemperatureBandResponseSchema,
  approximate: z.literal(true).exactOptional(),
  sources: listSchema(requiredLongTextResponseSchema).exactOptional()
});

const infectionCriteriaResponseSchema = z.object({
  minimumTemperature: z.number().exactOptional(),
  meanTemperature: meanTemperatureBandResponseSchema.exactOptional(),
  humidHours: z.number().int().min(1).exactOptional(),
  minimumPrecipitation: z.number().positive().exactOptional(),
  consecutiveDays: z.number().int().min(1),
  approximate: z.literal(true).exactOptional(),
  sources: listSchema(requiredLongTextResponseSchema).exactOptional()
});

export const anomalyResponseSchema = z.object({
  // Stored ids are short texts, not always UUIDs.
  id: z.string().min(1).max(REQUEST_LIMITS.shortText),
  version: z.number().int().min(0),
  slug: requiredShortTextResponseSchema,
  name: requiredShortTextResponseSchema,
  scientificName: requiredShortTextResponseSchema.exactOptional(),
  category: z.enum(ANOMALY_CATEGORIES),
  description: requiredLongTextResponseSchema.exactOptional(),
  symptoms: textListSchema.exactOptional(),
  damage: textListSchema.exactOptional(),
  causes: textListSchema.exactOptional(),
  affectedCrops: textListSchema.exactOptional(),
  prevention: textListSchema.exactOptional(),
  treatment: textListSchema.exactOptional(),
  naturalEnemies: textListSchema.exactOptional(),
  resources: listSchema(supportResourceResponseSchema).exactOptional(),
  confusedWith: listSchema(slugResponseSchema).exactOptional(),
  remedies: listSchema(anomalyRemedyResponseSchema).exactOptional(),
  emergence: emergenceResponseSchema.exactOptional(),
  riskSeason: riskSeasonResponseSchema.exactOptional(),
  infectionCriteria: infectionCriteriaResponseSchema.exactOptional(),
  status: z.enum(['ACTIVE', 'DELETED']),
  deletedAt: z.iso.datetime().exactOptional(),
  metadata: metadataResponseSchema
});

export type AnomalyResponse = z.output<typeof anomalyResponseSchema>;

/** An anomaly read with `fields[anomalies]`: `id` plus any requested fields. */
export type AnomalyFieldsetResponse = Pick<AnomalyResponse, 'id'> &
  Partial<Omit<AnomalyResponse, 'id'>>;

/**
 * Output check of an anomaly read: the full schema without a fieldset, or only
 * `id` and the requested fields, each with its full contract shape.
 */
export const anomalyFieldsetResponseSchema = (
  fields?: readonly AnomalyField[]
): z.ZodType<AnomalyFieldsetResponse> =>
  fields === undefined
    ? anomalyResponseSchema
    : anomalyResponseSchema.pick(fieldsetMask(fields));
