import { z } from 'zod';

const weatherCoordinatesSchema = z.object({
  latitude: z.number(),
  longitude: z.number()
});

const weatherTemperatureSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  mean: z.number().optional()
});

const weatherForecastDaySchema = z.object({
  date: z.string(),
  temperature: weatherTemperatureSchema,
  precipitation: z.number().optional()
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
  precipitation: z.number().optional()
});

export const weatherHistoryResponseSchema = z.object({
  cell: z.string(),
  coordinates: weatherCoordinatesSchema,
  range: weatherDateRangeSchema,
  days: z.array(weatherHistoryDaySchema),
  uncovered: z.array(weatherDateRangeSchema)
});
