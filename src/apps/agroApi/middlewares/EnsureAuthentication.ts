import type { Request, Response, NextFunction } from 'express';
import type { EncrypterTool } from '../../../Contexts/shared/plugins/EncrypterTool.js';
import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import { createError, HttpError } from '../../../shared/errors/index.js';
import {
  AUTHENTICATION_FAILED,
  AUTHENTICATION_REJECTED,
  authRejectionFields,
  requestLogFields
} from './helpers/index.js';

type AuthDeps = {
  logger: AppLogger;
  encrypter: EncrypterTool;
};

const ACCESS_DENIED = 'Access denied';

const getAdminDenyReason = (user: unknown): string | null => {
  if (!user || !Array.isArray((user as { roles?: unknown }).roles))
    return 'missing_roles';
  if (!(user as { roles: string[] }).roles.includes('admin'))
    return 'insufficient_role';

  return null;
};

const CATALOG_MAINTAINER_ROLES: ReadonlySet<string> = new Set([
  'admin',
  'collaborator'
]);

const getCatalogMaintainerDenyReason = (user: unknown): string | null => {
  if (!user || !Array.isArray((user as { roles?: unknown }).roles))
    return 'missing_roles';
  if (
    !(user as { roles: string[] }).roles.some((role) =>
      CATALOG_MAINTAINER_ROLES.has(role)
    )
  )
    return 'insufficient_role';

  return null;
};

export class EnsureAuthentication {
  static async run(
    { logger, encrypter }: AuthDeps,
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const token: string = req.headers.authorization ?? '';
      if (!token?.startsWith('Bearer ')) {
        logger.warn(
          AUTHENTICATION_REJECTED,
          undefined,
          authRejectionFields(req, 'missing_bearer')
        );
        return next(createError.auth('Invalid token'));
      }

      const trimmedToken = token.replace('Bearer ', '');

      const userData = await encrypter.verifyToken(trimmedToken);
      if (!userData) {
        logger.warn(
          AUTHENTICATION_REJECTED,
          undefined,
          authRejectionFields(req, 'invalid_token')
        );
        return next(createError.auth('Invalid token'));
      }

      res.locals.user = { ...userData, token: trimmedToken };
      next();
    } catch (error) {
      if (!(error instanceof HttpError)) {
        logger.error(AUTHENTICATION_FAILED, error, requestLogFields(req));
      }
      next(error);
    }
  }

  static isAdministrator(
    { logger }: Pick<AuthDeps, 'logger'>,
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    const user = res.locals.user as { roles?: string[] };
    const denyReason = getAdminDenyReason(user);

    if (denyReason) {
      logger.warn(
        ACCESS_DENIED,
        undefined,
        authRejectionFields(req, denyReason)
      );
      throw createError.forbidden('Insufficient permissions');
    }

    return next();
  }

  static isCatalogMaintainer(
    { logger }: Pick<AuthDeps, 'logger'>,
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    const user = res.locals.user as { roles?: string[] };
    const denyReason = getCatalogMaintainerDenyReason(user);

    if (denyReason) {
      logger.warn(
        ACCESS_DENIED,
        undefined,
        authRejectionFields(req, denyReason)
      );
      throw createError.forbidden('Insufficient permissions');
    }

    return next();
  }
}
