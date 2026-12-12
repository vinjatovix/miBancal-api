import type { Request } from 'express';

import { requestLogFields } from './requestLogContext.js';

// Dashboards and runbook queries match these texts exactly.
export const AUTHENTICATION_REJECTED = 'Authentication rejected';
export const AUTHENTICATION_FAILED = 'Authentication failed unexpectedly';

export const authRejectionFields = (
  req: Request,
  reason: string
): Record<string, string> => ({ reason, ...requestLogFields(req) });
