import type { Router } from 'express';

import {
  deleteCultivationLogEntryRequest,
  getCultivationLogEntryByIdRequest,
  listCultivationLogEntriesRequest,
  previewEntryDeletionRequest,
  recordCultivationLogEntryRequest
} from '../../controllers/CultivationLogEntries/requestSchemas.js';
import { auth, validateRequest } from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { cultivationLogEntryApiInvoker } from './cultivationLogEntryApiInvoker.js';

const prefix = API_PREFIXES.cultivationLogEntries;

// An entry is a fact: it is recorded and deleted, never edited, so there is no
// route to change one and no version to match on delete.
export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.post(
    `${prefix}/`,
    auth,
    validateRequest(recordCultivationLogEntryRequest),
    cultivationLogEntryApiInvoker('recordCultivationLogEntry')
  );

  router.get(
    `${prefix}`,
    auth,
    validateRequest(listCultivationLogEntriesRequest),
    cultivationLogEntryApiInvoker('listCultivationLogEntries')
  );

  router.get(
    `${prefix}/:id`,
    auth,
    validateRequest(getCultivationLogEntryByIdRequest),
    cultivationLogEntryApiInvoker('getCultivationLogEntryById')
  );

  router.get(
    `${prefix}/:id/deletion-preview`,
    auth,
    validateRequest(previewEntryDeletionRequest),
    cultivationLogEntryApiInvoker('previewEntryDeletion')
  );

  router.delete(
    `${prefix}/:id`,
    auth,
    validateRequest(deleteCultivationLogEntryRequest),
    cultivationLogEntryApiInvoker('deleteCultivationLogEntry')
  );
};
