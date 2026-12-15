import type { RequestSchemas } from '../../middlewares/validateRequest.js';
import { emptyBody, emptyQuery } from '../../shared/requestSchemas.js';

export const getAnomalyAlertSummaryRequest = {
  query: emptyQuery,
  body: emptyBody
} satisfies RequestSchemas;
