import type { Router } from 'express';

import {
  copyBedRequest,
  createBedRequest,
  deleteBedRequest,
  getBedByIdRequest,
  handOverBedRequest,
  listBedsRequest,
  updateBedRequest
} from '../../controllers/Beds/requestSchemas.js';
import {
  auth,
  requireIfMatch,
  validateRequest
} from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { bedApiInvoker } from './bedApiInvoker.js';

const prefix = API_PREFIXES.beds;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    `${prefix}/`,
    auth,
    validateRequest(createBedRequest),
    bedApiInvoker('createBed')
  );

  router.post(
    `${prefix}/:id/copies`,
    auth,
    validateRequest(copyBedRequest),
    bedApiInvoker('copyBed')
  );

  router.post(
    `${prefix}/:id/handover`,
    auth,
    requireIfMatch,
    validateRequest(handOverBedRequest),
    bedApiInvoker('handOverBed')
  );

  router.get(
    `${prefix}`,
    auth,
    validateRequest(listBedsRequest),
    bedApiInvoker('listUserBeds')
  );

  router.get(
    `${prefix}/:id`,
    auth,
    validateRequest(getBedByIdRequest),
    bedApiInvoker('getBedById')
  );

  router.patch(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(updateBedRequest),
    bedApiInvoker('updateBed')
  );

  router.delete(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(deleteBedRequest),
    bedApiInvoker('deleteBed')
  );
};
