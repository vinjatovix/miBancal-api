import { z } from 'zod';

import {
  ANOMALY_FIELDS,
  ANOMALY_RELATIONS,
  type AnomalyField,
  type AnomalyRelation
} from '../../../../Contexts/Agro/Anomalies/application/queries/index.js';
import {
  EMERGENCE_FLIGHTS_MAX,
  EMERGENCE_POINTS
} from '../../../../Contexts/Agro/Anomalies/domain/emergence/index.js';
import type { AnomalyFilter } from '../../../../Contexts/Agro/Anomalies/domain/entities/types/AnomalyFilter.js';
import {
  ANOMALY_CATEGORIES,
  REMEDY_PURPOSES
} from '../../../../Contexts/Agro/Anomalies/domain/entities/types/index.js';
import {
  INFECTION_CONSECUTIVE_DAYS,
  INFECTION_HUMID_HOURS,
  MINIMUM_PRECIPITATION_MAX,
  SEASON_MONTH,
  SEASON_MONTH_COUNT,
  WEATHER_RISK_TEMPERATURE
} from '../../../../Contexts/Agro/Anomalies/domain/weatherRisk/index.js';
import type { QueryOptions } from '../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import {
  enumField,
  exactField,
  fieldsetSchema,
  includeSchema,
  listQuerySchema,
  readQuerySchema,
  textItem
} from '../../shared/listQuerySchema.js';
import {
  citationSourcesSchema,
  degreeDayBaseTemperatureSchema,
  degreeDayUpperCutoffSchema,
  emptyBody,
  emptyQuery,
  listSchema,
  requiredLongTextSchema,
  requiredShortTextSchema,
  supportResourceSchema,
  trimmedLongTextSchema
} from '../../shared/requestSchemas.js';

// Required texts use the same schemas in create and update, so a PATCH cannot
// store what create rejects. Optional keys use `.exactOptional()` so the parsed
// body is assignable to the Anomaly DTOs under `exactOptionalPropertyTypes`.

/** Kebab-case, `1..120` (FR-002). Rejected at the transport boundary. */
const anomalySlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Expected a kebab-case slug'
  })
  // A UUID is valid kebab-case, but reads interpret a UUID-shaped key as an id
  // (`idOrSlug`), so a UUID-shaped slug would be unreachable by slug. Reserve
  // the shape at creation to keep the id/slug lookup unambiguous.
  .refine((value) => !z.uuid().safeParse(value).success, {
    message: 'A slug cannot have the shape of a UUID'
  });

const categorySchema = z.enum(ANOMALY_CATEGORIES);

const remedySchema = z.object({
  input: anomalySlugSchema,
  purposes: listSchema(z.enum(REMEDY_PURPOSES)).exactOptional(),
  resources: listSchema(supportResourceSchema).exactOptional()
});

const remediesSchema = listSchema(remedySchema);

/** List ≤ 50 of trimmed strings ≤ 2000. Blanks/dups dropped by the domain. */
const textListSchema = listSchema(trimmedLongTextSchema);

// PATCH: `.nullable()` marks the optional fields that `null` clears; required
// fields keep rejecting `null`.
const clearable = <T extends z.ZodType>(schema: T) =>
  schema.nullable().exactOptional();

const countFromSchema = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31)
});

// Order, increase, the mandatory first adults, the order of the flights and
// the closing end belong to the domain `PestEmergence`: it sees the resulting
// model, not only the submitted fragment.
const thresholdSchema = z.object({
  point: z.enum(EMERGENCE_POINTS),
  degreeDays: z.number().positive(),
  approximate: z.boolean().exactOptional(),
  description: requiredLongTextSchema.exactOptional()
});

const thresholdsSchema = z
  .array(thresholdSchema)
  .min(1)
  .max(EMERGENCE_POINTS.length);

const flightSchema = z.object({ thresholds: thresholdsSchema });

const flightsSchema = z.array(flightSchema).min(1).max(EMERGENCE_FLIGHTS_MAX);

const createEmergenceSchema = z.object({
  baseTemperature: degreeDayBaseTemperatureSchema,
  upperCutoff: degreeDayUpperCutoffSchema.exactOptional(),
  countFrom: countFromSchema,
  flights: flightsSchema,
  sources: citationSourcesSchema.exactOptional()
});

const updateEmergenceSchema = z.object({
  baseTemperature: degreeDayBaseTemperatureSchema.exactOptional(),
  upperCutoff: clearable(degreeDayUpperCutoffSchema),
  countFrom: countFromSchema.exactOptional(),
  flights: flightsSchema.exactOptional(),
  sources: clearable(citationSourcesSchema)
});

// Distinct months, a band holding at least one bound with its minimum below
// its maximum, and a temperature and a moisture requirement present belong to
// the domain blocks: they see the resulting block, not the fragment.
const weatherRiskTemperatureSchema = z
  .number()
  .min(WEATHER_RISK_TEMPERATURE.min)
  .max(WEATHER_RISK_TEMPERATURE.max);

const meanTemperatureBandSchema = z.object({
  min: weatherRiskTemperatureSchema.exactOptional(),
  max: weatherRiskTemperatureSchema.exactOptional()
});

const seasonMonthsSchema = z
  .array(z.number().int().min(SEASON_MONTH.min).max(SEASON_MONTH.max))
  .min(SEASON_MONTH_COUNT.min)
  .max(SEASON_MONTH_COUNT.max);

const humidHoursSchema = z
  .number()
  .int()
  .min(INFECTION_HUMID_HOURS.min)
  .max(INFECTION_HUMID_HOURS.max);

const minimumPrecipitationSchema = z
  .number()
  .gt(0)
  .max(MINIMUM_PRECIPITATION_MAX);

const infectionConsecutiveDaysSchema = z
  .number()
  .int()
  .min(INFECTION_CONSECUTIVE_DAYS.min)
  .max(INFECTION_CONSECUTIVE_DAYS.max);

const riskSeasonCreateSchema = z.object({
  months: seasonMonthsSchema,
  meanTemperature: meanTemperatureBandSchema,
  approximate: z.boolean().exactOptional(),
  sources: citationSourcesSchema.exactOptional()
});

const riskSeasonPatchSchema = z.object({
  months: seasonMonthsSchema.exactOptional(),
  meanTemperature: meanTemperatureBandSchema.exactOptional(),
  approximate: clearable(z.boolean()),
  sources: clearable(citationSourcesSchema)
});

const infectionCriteriaCreateSchema = z.object({
  minimumTemperature: weatherRiskTemperatureSchema.exactOptional(),
  meanTemperature: meanTemperatureBandSchema.exactOptional(),
  humidHours: humidHoursSchema.exactOptional(),
  minimumPrecipitation: minimumPrecipitationSchema.exactOptional(),
  consecutiveDays: infectionConsecutiveDaysSchema,
  approximate: z.boolean().exactOptional(),
  sources: citationSourcesSchema.exactOptional()
});

const infectionCriteriaPatchSchema = z.object({
  minimumTemperature: clearable(weatherRiskTemperatureSchema),
  meanTemperature: clearable(meanTemperatureBandSchema),
  humidHours: clearable(humidHoursSchema),
  minimumPrecipitation: clearable(minimumPrecipitationSchema),
  consecutiveDays: infectionConsecutiveDaysSchema.exactOptional(),
  approximate: clearable(z.boolean()),
  sources: clearable(citationSourcesSchema)
});

/** A UUID is looked up by id; anything else by slug. Trimmed, `1..200`. */
const anomalyIdOrSlugParams = z.object({
  idOrSlug: requiredShortTextSchema
});

const createAnomalyBody = z.object({
  id: z.uuid(),
  slug: anomalySlugSchema,
  name: requiredShortTextSchema,
  category: categorySchema,
  scientificName: requiredShortTextSchema.exactOptional(),
  description: requiredLongTextSchema.exactOptional(),
  symptoms: textListSchema.exactOptional(),
  damage: textListSchema.exactOptional(),
  causes: textListSchema.exactOptional(),
  affectedCrops: textListSchema.exactOptional(),
  prevention: textListSchema.exactOptional(),
  treatment: textListSchema.exactOptional(),
  naturalEnemies: textListSchema.exactOptional(),
  resources: listSchema(supportResourceSchema).exactOptional(),
  confusedWith: listSchema(anomalySlugSchema).exactOptional(),
  remedies: remediesSchema.exactOptional(),
  emergence: createEmergenceSchema.exactOptional(),
  riskSeason: riskSeasonCreateSchema.exactOptional(),
  infectionCriteria: infectionCriteriaCreateSchema.exactOptional()
});

export const createAnomalyRequest = {
  query: emptyQuery,
  body: createAnomalyBody
} satisfies RequestSchemas;

// JSON Merge Patch: `{}` accepted (no-op), the version check still applies.
// `id`, `slug`, `version`, `status` and `metadata` are rejected (strict object).
// Optional texts and guidance lists accept `null` to clear them.
const updateAnomalyBody = z.object({
  name: requiredShortTextSchema.exactOptional(),
  category: categorySchema.exactOptional(),
  scientificName: clearable(requiredShortTextSchema),
  description: clearable(requiredLongTextSchema),
  symptoms: clearable(textListSchema),
  damage: clearable(textListSchema),
  causes: clearable(textListSchema),
  affectedCrops: clearable(textListSchema),
  prevention: clearable(textListSchema),
  treatment: clearable(textListSchema),
  naturalEnemies: clearable(textListSchema),
  resources: clearable(listSchema(supportResourceSchema)),
  confusedWith: clearable(listSchema(anomalySlugSchema)),
  remedies: clearable(remediesSchema),
  emergence: clearable(updateEmergenceSchema),
  riskSeason: clearable(riskSeasonPatchSchema),
  infectionCriteria: clearable(infectionCriteriaPatchSchema)
});

export const updateAnomalyRequest = {
  params: anomalyIdOrSlugParams,
  query: emptyQuery,
  body: updateAnomalyBody
} satisfies RequestSchemas;

export const deleteAnomalyRequest = {
  params: anomalyIdOrSlugParams,
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;

// JSON:API `fields[anomalies]` and `include=remedies`, on every anomaly read.
const anomalySelection = {
  fields: fieldsetSchema('anomalies', ANOMALY_FIELDS),
  include: includeSchema(ANOMALY_RELATIONS)
};

export const getAnomalyByIdOrSlugRequest = {
  params: anomalyIdOrSlugParams,
  query: readQuerySchema(anomalySelection),
  body: emptyBody
} satisfies RequestSchemas;

// The output type is checked against what `ListAnomalies` takes.
const listAnomaliesQuery = listQuerySchema({
  filter: {
    slug: exactField(textItem),
    category: enumField(ANOMALY_CATEGORIES),
    remedy: exactField(anomalySlugSchema)
  },
  sortableKeys: ['name', 'slug'],
  ...anomalySelection
}) satisfies z.ZodType<
  QueryOptions<AnomalyFilter, AnomalyField, AnomalyRelation>
>;

export const listAnomaliesRequest = {
  query: listAnomaliesQuery,
  body: emptyBody
} satisfies RequestSchemas;
