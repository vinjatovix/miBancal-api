import type { NextFunction, Request, Response } from 'express';

import { authenticationDependencies } from './authenticationDependencies.js';
import { EnsureAuthentication } from './EnsureAuthentication.js';

export const auth = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  await EnsureAuthentication.run(
    authenticationDependencies(req),
    req,
    res,
    next
  );
};
