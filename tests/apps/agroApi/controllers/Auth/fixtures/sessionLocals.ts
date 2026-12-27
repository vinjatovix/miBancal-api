import type { SessionLocals } from '../../../../../../src/apps/agroApi/shared/currentSession.js';
import type { User } from '../../../../../../src/Contexts/Auth/domain/entities/User.js';
import type { UserSession } from '../../../../../../src/Contexts/Auth/domain/entities/UserSession.js';

/** What the authentication middlewares leave for this account and session. */
export const sessionLocalsOf = (
  user: User,
  session: UserSession
): SessionLocals => ({
  user: {
    id: user.id,
    username: user.username.value,
    email: user.email.value,
    roles: user.roles.toPrimitives()
  },
  session: { id: session.id, tokenExpiresAt: session.expiresAt }
});
