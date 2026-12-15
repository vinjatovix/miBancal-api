import type { Router } from 'express';

import {
  createGreenhouseRequest,
  deleteGreenhouseRequest,
  getGreenhouseRequest,
  listGreenhousesRequest,
  updateGreenhouseRequest
} from '../../controllers/Greenhouses/requestSchemas.js';
import {
  auth,
  requireIfMatch,
  validateRequest
} from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { greenhouseApiInvoker } from './greenhouseApiInvoker.js';

const prefix = `${API_PREFIXES.locations}/:locationId/greenhouses`;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    prefix,
    auth,
    validateRequest(createGreenhouseRequest),
    greenhouseApiInvoker('createGreenhouse')
  );

  router.get(
    prefix,
    auth,
    validateRequest(listGreenhousesRequest),
    greenhouseApiInvoker('listGreenhouses')
  );

  router.get(
    `${prefix}/:id`,
    auth,
    validateRequest(getGreenhouseRequest),
    greenhouseApiInvoker('getGreenhouse')
  );

  router.patch(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(updateGreenhouseRequest),
    greenhouseApiInvoker('updateGreenhouse')
  );

  router.delete(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(deleteGreenhouseRequest),
    greenhouseApiInvoker('deleteGreenhouse')
  );
};
