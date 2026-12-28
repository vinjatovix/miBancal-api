import type { Router } from 'express';

import {
  batchPlacePlantInstancesRequest,
  batchRemovePlantInstancesRequest,
  batchUpdatePlantInstancesRequest,
  deletePlantInstanceRequest,
  getPlantInstanceByIdRequest,
  handOverPlantInstancesRequest,
  listCropHistoryRequest,
  listPlantInstancesRequest,
  placePlantInstanceRequest,
  transplantPlantInstancesRequest,
  updatePlantInstanceRequest
} from '../../controllers/PlantInstances/requestSchemas.js';
import {
  auth,
  requireIfMatch,
  validateRequest
} from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { plantInstanceApiInvoker } from './plantInstanceApiInvoker.js';

const prefix = API_PREFIXES.plantInstances;

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    `${prefix}`,
    auth,
    validateRequest(placePlantInstanceRequest),
    plantInstanceApiInvoker('placePlantInstance')
  );

  router.get(
    `${prefix}`,
    auth,
    validateRequest(listPlantInstancesRequest),
    plantInstanceApiInvoker('listPlantInstances')
  );

  router.post(
    `${prefix}/batch`,
    auth,
    validateRequest(batchPlacePlantInstancesRequest),
    plantInstanceApiInvoker('placePlantInstanceBatch')
  );

  router.patch(
    `${prefix}/batch`,
    auth,
    validateRequest(batchUpdatePlantInstancesRequest),
    plantInstanceApiInvoker('updatePlantInstanceBatch')
  );

  router.delete(
    `${prefix}/batch`,
    auth,
    validateRequest(batchRemovePlantInstancesRequest),
    plantInstanceApiInvoker('removePlantInstanceBatch')
  );

  router.post(
    `${prefix}/transplant`,
    auth,
    validateRequest(transplantPlantInstancesRequest),
    plantInstanceApiInvoker('transplantPlantInstances')
  );

  router.post(
    `${prefix}/handover`,
    auth,
    validateRequest(handOverPlantInstancesRequest),
    plantInstanceApiInvoker('handOverPlantInstances')
  );

  router.get(
    `${prefix}/history`,
    auth,
    validateRequest(listCropHistoryRequest),
    plantInstanceApiInvoker('listCropHistory')
  );

  router.get(
    `${prefix}/:id`,
    auth,
    validateRequest(getPlantInstanceByIdRequest),
    plantInstanceApiInvoker('getPlantInstanceById')
  );

  router.patch(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(updatePlantInstanceRequest),
    plantInstanceApiInvoker('updatePlantInstance')
  );

  router.delete(
    `${prefix}/:id`,
    auth,
    requireIfMatch,
    validateRequest(deletePlantInstanceRequest),
    plantInstanceApiInvoker('removePlantInstance')
  );
};
