import { z } from 'zod';

import {
  EMPTY_WEATHER_VARIABLE_SELECTION,
  WEATHER_VARIABLES,
  type WeatherVariableSelection
} from '../../../../Contexts/Weather/shared/domain/index.js';
import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { listEntries } from '../../shared/listQuerySchema.js';
import { emptyBody, REQUEST_LIMITS } from '../../shared/requestSchemas.js';

const optionalCoordinate = z.coerce.number().optional();

const weatherVariablesQuery = listEntries
  .pipe(z.array(z.enum(WEATHER_VARIABLES)).max(REQUEST_LIMITS.listItems))
  .transform((variables): WeatherVariableSelection => new Set(variables))
  .default(EMPTY_WEATHER_VARIABLE_SELECTION);

const forecastQuery = z.object({
  latitude: optionalCoordinate,
  longitude: optionalCoordinate,
  days: z.coerce.number().optional(),
  variables: weatherVariablesQuery
});

export const getWeatherForecastRequest = {
  query: forecastQuery,
  body: emptyBody
} satisfies RequestSchemas;

const historyQuery = z.object({
  latitude: optionalCoordinate,
  longitude: optionalCoordinate,
  from: z.string().optional(),
  to: z.string().optional(),
  variables: weatherVariablesQuery
});

export const getWeatherHistoryRequest = {
  query: historyQuery,
  body: emptyBody
} satisfies RequestSchemas;
