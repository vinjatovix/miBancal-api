import type { AppLogger } from '../../../Contexts/shared/plugins/logger.plugin.js';

export const reportRouteLoadFailure = (
  logger: AppLogger,
  file: string,
  err: unknown
): never => {
  logger.error('Failed to load route file', err, { file });
  throw err;
};
