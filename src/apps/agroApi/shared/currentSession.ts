import type { Response } from 'express';

import type { UserSessionInfo } from '../../../Contexts/Auth/application/index.js';

export type SessionLocals = {
  user: UserSessionInfo;
  session: { id: string; tokenExpiresAt: Date };
};

export const currentSession = (
  res: Response
): { userId: string; sessionId: string; tokenExpiresAt: Date } => {
  const { user, session } = res.locals as SessionLocals;

  return {
    userId: user.id,
    sessionId: session.id,
    tokenExpiresAt: session.tokenExpiresAt
  };
};
