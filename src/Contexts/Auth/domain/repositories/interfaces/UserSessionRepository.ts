import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import type { UserSession } from '../../entities/UserSession.js';
import type { UserSessionId } from '../../UserSessionId.js';

export interface UserSessionRepository {
  create(session: UserSession): Promise<void>;

  searchById(id: UserSessionId): Promise<Nullable<UserSession>>;

  /**
   * Moves the expiry forward, never back, while the session is still open at
   * `at`. Answers whether it was, and never stores a missing session.
   */
  extend(id: UserSessionId, expiresAt: Date, at: Date): Promise<boolean>;

  /** Closes the session. Answers `false` when none was left to close. */
  close(id: UserSessionId, closedAt: Date): Promise<boolean>;
}
