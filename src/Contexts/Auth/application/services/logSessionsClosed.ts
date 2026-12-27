import type { AppLogger } from '../../../shared/plugins/index.js';

export type SessionsClosedCause =
  'signOutAll' | 'passwordChange' | 'passwordReset' | 'deletionRequest';

export const logSessionsClosed = (
  logger: AppLogger,
  userId: string,
  cause: SessionsClosedCause
): void => {
  logger.info('Sessions closed', { userId, cause });
};
