import { z } from 'zod';

import { LOCAL_DATE_TIME_PATTERN } from '../../../../Contexts/Weather/shared/domain/index.js';

const weatherCoordinatesSchema = z.object({
  latitude: z.number(),
  longitude: z.number()
});

const weatherTemperatureSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  mean: z.number().optional()
});

const nonNegative = z.number().nonnegative();

const localDateTime = z.string().regex(LOCAL_DATE_TIME_PATTERN);

const nonEmptyObject = <T extends z.ZodRawShape>(shape: T) =>
  z.object(shape).refine((value) => Object.keys(value).length > 0, {
    message: 'Expected at least one property'
  });

const soilLayersSchema = z
  .array(
    z.object({
      fromCm: z.int().nonnegative(),
      toCm: z.int().nonnegative(),
      mean: z.number()
    })
  )
  .min(1);

const minMaxMeanSchema = nonEmptyObject({
  min: z.number().optional(),
  max: z.number().optional(),
  mean: z.number().optional()
});

const historyAgronomicFields = {
  et0: nonNegative.optional(),
  vpd: z.object({ max: nonNegative }).optional(),
  soilTemperature: soilLayersSchema.optional(),
  soilMoisture: soilLayersSchema.optional(),
  photoperiod: nonEmptyObject({
    daylightSeconds: nonNegative.optional(),
    sunshineSeconds: nonNegative.optional(),
    sunrise: localDateTime.optional(),
    sunset: localDateTime.optional()
  }).optional(),
  gdd: nonNegative.optional(),
  relativeHumidity: minMaxMeanSchema.optional(),
  precipitationHours: nonNegative.optional(),
  wind: nonEmptyObject({
    speedMax: nonNegative.optional(),
    gustsMax: nonNegative.optional()
  }).optional(),
  solarRadiation: z.object({ shortwaveSum: nonNegative }).optional(),
  weatherCode: z.int().min(0).max(99).optional(),
  moon: z
    .object({
      phase: z.number().min(0).lt(1),
      moonrise: localDateTime.optional(),
      moonset: localDateTime.optional()
    })
    .optional()
};

const forecastAgronomicFields = {
  ...historyAgronomicFields,
  precipitationProbability: minMaxMeanSchema.optional(),
  leafWetness: z.object({ probabilityMean: nonNegative.max(100) }).optional()
};

const weatherForecastDaySchema = z.object({
  date: z.string(),
  temperature: weatherTemperatureSchema,
  precipitation: z.number().optional(),
  ...forecastAgronomicFields
});

const weatherCacheMetaSchema = z.object({
  stale: z.boolean(),
  generatedAt: z.string(),
  expiresAt: z.string()
});

export const weatherForecastResponseSchema = z.object({
  cell: z.string(),
  coordinates: weatherCoordinatesSchema,
  source: z.literal('open-meteo'),
  cache: weatherCacheMetaSchema,
  days: z.array(weatherForecastDaySchema)
});

const weatherDateRangeSchema = z.object({
  from: z.string(),
  to: z.string()
});

const weatherHistoryDaySchema = z.object({
  date: z.string(),
  temperature: weatherTemperatureSchema,
  precipitation: z.number().optional(),
  ...historyAgronomicFields
});

export const weatherHistoryResponseSchema = z.object({
  cell: z.string(),
  coordinates: weatherCoordinatesSchema,
  range: weatherDateRangeSchema,
  days: z.array(weatherHistoryDaySchema),
  uncovered: z.array(weatherDateRangeSchema)
});
