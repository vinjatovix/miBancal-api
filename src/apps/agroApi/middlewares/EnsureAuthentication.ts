import type { Request, Response, NextFunction } from 'express';
import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import { createError } from '../../../shared/errors/index.js';
import {
  authenticateBearer,
  type AuthenticationDependencies,
  authRejectionFields,
  BEARER_PREFIX,
  rejectAuthentication
} from './helpers/index.js';

type AuthDeps = {
  logger: AppLogger;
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
    deps: AuthenticationDependencies,
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    if (!req.headers.authorization?.startsWith(BEARER_PREFIX)) {
      next(rejectAuthentication(deps.logger, req, 'missing_bearer'));
      return;
    }

    await authenticateBearer(deps, req, res, next);
  }

  static isAdministrator(
    { logger }: AuthDeps,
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
    { logger }: AuthDeps,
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
