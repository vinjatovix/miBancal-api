import { z } from 'zod';

import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { emptyBody } from '../../shared/requestSchemas.js';

const optionalCoordinate = z.coerce.number().optional();

const forecastQuery = z.object({
  latitude: optionalCoordinate,
  longitude: optionalCoordinate,
  days: z.coerce.number().optional()
});

export const getWeatherForecastRequest = {
  query: forecastQuery,
  body: emptyBody
} satisfies RequestSchemas;

const historyQuery = z.object({
  latitude: optionalCoordinate,
  longitude: optionalCoordinate,
  from: z.string().optional(),
  to: z.string().optional()
});

export const getWeatherHistoryRequest = {
  query: historyQuery,
  body: emptyBody
} satisfies RequestSchemas;
