import type { Router } from 'express';

import { getAnomalyAlertSummaryRequest } from '../../controllers/AnomalyAlerts/requestSchemas.js';
import { auth, validateRequest } from '../../middlewares/index.js';
import type { RegisterRoutes } from '../route.types.js';
import { API_PREFIXES } from '../shared/apiPrefixes.js';
import { anomalyAlertApiInvoker } from './anomalyAlertApiInvoker.js';

export const registerRoutes: RegisterRoutes = (router: Router): void => {
  router.get(
    API_PREFIXES.anomalyAlerts,
    auth,
    validateRequest(getAnomalyAlertSummaryRequest),
    anomalyAlertApiInvoker('getAnomalyAlertSummary')
  );
};
