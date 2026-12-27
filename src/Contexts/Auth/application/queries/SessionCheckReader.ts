import type { Nullable } from '../../../../shared/domain/types/Nullable.js';
import type { UserSession } from '../../domain/entities/UserSession.js';
import type { UserSessionId } from '../../domain/UserSessionId.js';
import type { SessionGeneration } from '../../domain/value-objects/index.js';

export type SessionAccount = {
  readonly id: string;
  readonly email: string;
  readonly username: string;
  readonly roles: readonly string[];
  readonly sessionGeneration: SessionGeneration;
  readonly isPendingDeletion: boolean;
};

export type SessionCheck = {
  readonly session: UserSession;
  /** Absent when the account was erased. */
  readonly account?: SessionAccount;
};

export interface SessionCheckReader {
  read(sessionId: UserSessionId): Promise<Nullable<SessionCheck>>;
}
