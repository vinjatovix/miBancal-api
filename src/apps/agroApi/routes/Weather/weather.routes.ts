import type { Router } from 'express';

import {
  getWeatherForecastRequest,
  getWeatherHistoryRequest
} from '../../controllers/Weather/requestSchemas.js';
import { auth, validateRequest } from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { weatherApiInvoker } from './weatherApiInvoker.js';

const prefix = API_PREFIXES.weather;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.get(
    `${prefix}/forecast`,
    auth,
    validateRequest(getWeatherForecastRequest),
    weatherApiInvoker('getWeatherForecast')
  );

  router.get(
    `${prefix}/history`,
    auth,
    validateRequest(getWeatherHistoryRequest),
    weatherApiInvoker('getWeatherHistory')
  );
};
