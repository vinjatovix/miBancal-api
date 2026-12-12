import type { Router } from 'express';

import {
  createSeedLotRequest,
  deleteSeedLotRequest,
  getSeedLotByIdRequest,
  getSeedLotGerminationRatioRequest,
  listSeedLotsRequest,
  updateSeedLotRequest
} from '../../controllers/SeedLots/requestSchemas.js';
import {
  auth,
  requireIfMatch,
  validateRequest
} from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { seedLotApiInvoker } from './seedLotApiInvoker.js';

const prefix = API_PREFIXES.seedLots;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    `${prefix}`,
    auth,
    validateRequest(createSeedLotRequest),
    seedLotApiInvoker('createSeedLot')
  );

  router.get(
    `${prefix}`,
    auth,
    validateRequest(listSeedLotsRequest),
    seedLotApiInvoker('listSeedLots')
  );

  router.get(
    `${prefix}/:id`,
    auth,
    validateRequest(getSeedLotByIdRequest),
    seedLotApiInvoker('getSeedLotById')
  );

  router.get(
    `${prefix}/:id/germination-ratio`,
    auth,
    validateRequest(getSeedLotGerminationRatioRequest),
    seedLotApiInvoker('getSeedLotGerminationRatio')
  );

  router.patch(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(updateSeedLotRequest),
    seedLotApiInvoker('updateSeedLot')
  );

  router.delete(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(deleteSeedLotRequest),
    seedLotApiInvoker('deleteSeedLot')
  );
};
