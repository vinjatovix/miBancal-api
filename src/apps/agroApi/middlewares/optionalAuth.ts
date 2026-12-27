import type { NextFunction, Request, Response } from 'express';

import { authenticationDependencies } from './authenticationDependencies.js';
import {
  authenticateBearer,
  BEARER_PREFIX,
  rejectAuthentication
} from './helpers/index.js';

export const optionalAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { authorization } = req.headers;
  if (!authorization) {
    next();
    return;
  }

  const deps = authenticationDependencies(req);
  if (!authorization.startsWith(BEARER_PREFIX)) {
    next(rejectAuthentication(deps.logger, req, 'invalid_bearer'));
    return;
  }

  await authenticateBearer(deps, req, res, next);
};
