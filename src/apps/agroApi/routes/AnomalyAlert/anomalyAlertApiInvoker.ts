import { makeInvoker } from 'awilix-express';

import type { GetAnomalyAlertSummaryController } from '../../controllers/AnomalyAlerts/GetAnomalyAlertSummaryController.js';

const api = ({
  getAnomalyAlertSummaryController
}: {
  getAnomalyAlertSummaryController: GetAnomalyAlertSummaryController;
}) => ({
  getAnomalyAlertSummary: getAnomalyAlertSummaryController.run
});

export const anomalyAlertApiInvoker = makeInvoker(api);
