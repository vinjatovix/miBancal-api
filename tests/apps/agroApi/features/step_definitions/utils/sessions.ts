import { assert } from 'chai';

import type { AppContainer } from '../../../../../../src/apps/agroApi/container.js';
import type { UserSessionPrimitives } from '../../../../../../src/Contexts/Auth/domain/entities/types/UserSessionPrimitives.js';
import type { UserSession } from '../../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import type { UserSessionRepository } from '../../../../../../src/Contexts/Auth/domain/repositories/interfaces/UserSessionRepository.js';
import type { EncrypterTool } from '../../../../../../src/Contexts/shared/plugins/index.js';
import { UserSessionMother } from '../../../../../Contexts/Auth/domain/mothers/UserSessionMother.js';

export type SessionAccount = {
  id: string;
  email: string;
  username: string;
  roles?: readonly string[];
};

export type SignedSession = {
  readonly session: UserSession;
  readonly token: string;
};

/**
 * A session and the token that names it. The token expires with the session
 * unless another expiry is given: to try an expired session, the token must
 * still be valid.
 */
export const signSession = async (
  container: AppContainer,
  { id, email, username, roles = ['user'] }: SessionAccount,
  {
    tokenExpiresAt,
    ...fields
  }: Partial<UserSessionPrimitives> & { tokenExpiresAt?: Date } = {}
): Promise<SignedSession> => {
  const session = UserSessionMother.create({ userId: id, ...fields });
  const token = await container
    .resolve<EncrypterTool>('encrypter')
    .signToken(
      { sid: session.id, id, email, username, roles: [...roles] },
      tokenExpiresAt ?? session.expiresAt
    );
  assert.exists(token, `Could not sign a session token for ${username}`);

  return { session, token };
};

export const storeSession = (
  container: AppContainer,
  session: UserSession
): Promise<void> =>
  container
    .resolve<UserSessionRepository>('userSessionRepository')
    .create(session);

/** Stores an open session of the account and answers its token. */
export const openSession = async (
  container: AppContainer,
  account: SessionAccount,
  fields: Parameters<typeof signSession>[2] = {}
): Promise<string> => {
  const { session, token } = await signSession(container, account, fields);
  await storeSession(container, session);

  return token;
};
