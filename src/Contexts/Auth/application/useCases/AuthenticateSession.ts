import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import type { UnknownRecord } from '../../../../shared/domain/types/UnknownRecord.js';
import { UuidValidator } from '../../../shared/domain/valueObject/index.js';
import type { EncrypterTool } from '../../../shared/plugins/index.js';
import {
  createUserSessionId,
  type UserSessionId
} from '../../domain/UserSessionId.js';
import type { UserSessionInfo } from '../interfaces/index.js';
import type {
  SessionAccount,
  SessionCheck,
  SessionCheckReader
} from '../queries/SessionCheckReader.js';

/** For the log only: a client never learns it. */
export type SessionRejection =
  | 'invalid_token'
  | 'token_without_session'
  | 'session_not_found'
  | 'session_expired'
  | 'session_closed'
  | 'account_not_found';

export type SessionAuthentication =
  | {
      readonly user: UserSessionInfo;
      readonly session: { readonly id: string; readonly tokenExpiresAt: Date };
      readonly rejection?: never;
    }
  | { readonly rejection: SessionRejection };

export type AuthenticateSessionDependencies = {
  encrypter: EncrypterTool;
  sessionCheckReader: SessionCheckReader;
  sessionClock: () => Date;
};

type SessionClaims = {
  sessionId: UserSessionId;
  userId: string;
  tokenExpiresAt: Date;
};

const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UuidValidator.isValid(value);

const sessionClaimsOf = ({
  sid,
  id,
  exp
}: UnknownRecord): Nullable<SessionClaims> =>
  isUuid(sid) && isUuid(id) && typeof exp === 'number'
    ? {
        sessionId: createUserSessionId(sid),
        userId: id,
        tokenExpiresAt: new Date(exp * 1000)
      }
    : null;

const admits = (
  { sessionGeneration, isPendingDeletion }: SessionAccount,
  session: SessionCheck['session']
): boolean => !isPendingDeletion && sessionGeneration.admits(session);

export class AuthenticateSession {
  private readonly encrypter: EncrypterTool;
  private readonly sessionCheckReader: SessionCheckReader;
  private readonly sessionClock: () => Date;

  constructor({
    encrypter,
    sessionCheckReader,
    sessionClock
  }: AuthenticateSessionDependencies) {
    this.encrypter = encrypter;
    this.sessionCheckReader = sessionCheckReader;
    this.sessionClock = sessionClock;
  }

  async execute(token: string): Promise<SessionAuthentication> {
    const payload = await this.encrypter.verifyToken(token);
    if (payload === null) return { rejection: 'invalid_token' };

    const claims = sessionClaimsOf(payload);
    if (claims === null) return { rejection: 'token_without_session' };

    const check = await this.sessionCheckReader.read(claims.sessionId);
    if (!check) return { rejection: 'session_not_found' };
    if (check.session.userId !== claims.userId) {
      return { rejection: 'session_not_found' };
    }

    return this.decide(check, claims.tokenExpiresAt);
  }

  private decide(
    { session, account }: SessionCheck,
    tokenExpiresAt: Date
  ): SessionAuthentication {
    if (session.isExpiredAt(this.sessionClock())) {
      return { rejection: 'session_expired' };
    }
    if (session.isClosed()) return { rejection: 'session_closed' };
    if (account === undefined) return { rejection: 'account_not_found' };
    if (!admits(account, session)) return { rejection: 'session_closed' };

    const { id, email, username, roles } = account;

    return {
      user: { id, email, username, roles: [...roles] },
      session: { id: session.id, tokenExpiresAt }
    };
  }
}
