import type { NextFunction, Request, Response } from 'express';

import { createError } from '../../../shared/errors/index.js';

export const UNKNOWN_PATH_MESSAGE = 'Not found';

// Mounted without a path so `req.route` stays unset and the request keeps
// the `unmatched` route label in the metric, the request log and the span.
export const answerUnknownPath = (
  _req: Request,
  _res: Response,
  next: NextFunction
): void => {
  next(createError.notFound(UNKNOWN_PATH_MESSAGE));
};
