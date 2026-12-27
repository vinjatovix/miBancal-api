import type { NextFunction, Request, Response } from 'express';

import type { AuthenticateSession } from '../../../../Contexts/Auth/application/index.js';
import { INVALID_SESSION_MESSAGE } from '../../../../Contexts/Auth/domain/errors/index.js';
import type { AppLogger } from '../../../../Contexts/shared/plugins/logger.plugin.js';
import {
  createError,
  type HttpError
} from '../../../../shared/errors/index.js';
import type { SessionLocals } from '../../shared/currentSession.js';
import {
  AUTHENTICATION_FAILED,
  AUTHENTICATION_REJECTED,
  authRejectionFields
} from './authLogEntry.js';
import { requestLogFields } from './requestLogContext.js';

export const BEARER_PREFIX = 'Bearer ';

export type AuthenticationDependencies = {
  logger: AppLogger;
  authenticateSession: Pick<AuthenticateSession, 'execute'>;
};

/** Logs why, and answers the same to the client whatever the reason. */
export const rejectAuthentication = (
  logger: AppLogger,
  req: Request,
  reason: string
): HttpError => {
  logger.warn(
    AUTHENTICATION_REJECTED,
    undefined,
    authRejectionFields(req, reason)
  );

  return createError.auth(INVALID_SESSION_MESSAGE);
};

const authenticate = async (
  { logger, authenticateSession }: AuthenticationDependencies,
  req: Request,
  res: Response,
  token: string
): Promise<unknown> => {
  try {
    const result = await authenticateSession.execute(token);
    if (result.rejection !== undefined) {
      return rejectAuthentication(logger, req, result.rejection);
    }

    const { user, session } = result;
    Object.assign(res.locals, { user, session } satisfies SessionLocals);
    return undefined;
  } catch (error: unknown) {
    // Never a 401: a client takes it for a sign-out.
    logger.error(AUTHENTICATION_FAILED, error, requestLogFields(req));
    return error;
  }
};

export const authenticateBearer = async (
  deps: AuthenticationDependencies,
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const token = (req.headers.authorization ?? '').replace(BEARER_PREFIX, '');
  const error = await authenticate(deps, req, res, token);

  if (error === undefined) next();
  else next(error);
};
