import type { Request } from 'express';

import type { AuthenticateSession } from '../../../Contexts/Auth/application/index.js';
import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';
import type { AppContainer } from '../container.js';
import type { AuthenticationDependencies } from './helpers/index.js';

type RequestWithContainer = Request & {
  container: AppContainer;
};

export const authenticationDependencies = (
  req: Request
): AuthenticationDependencies => {
  const { container } = req as RequestWithContainer;

  return {
    logger: container.resolve<AppLogger>('logger'),
    authenticateSession: container.resolve<AuthenticateSession>(
      'authenticateSession'
    )
  };
};
