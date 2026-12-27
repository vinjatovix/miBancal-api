import type {
  SessionCheck,
  SessionCheckReader
} from '../../../../src/Contexts/Auth/application/queries/SessionCheckReader.js';
import type { User } from '../../../../src/Contexts/Auth/domain/entities/User.js';
import type { UserSession } from '../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import type { Nullable } from '../../../../src/shared/domain/types/Nullable.js';

/** Answers the sessions that it holds, with the account stored for each. */
export class SessionCheckReaderFake implements SessionCheckReader {
  private readonly checks = new Map<string, SessionCheck>();
  private failure: Error | undefined;
  readonly reads: string[] = [];

  hold(session: UserSession, user?: User): this {
    this.checks.set(session.id, {
      session,
      ...(user && {
        account: {
          id: user.id,
          email: user.email.value,
          username: user.username.value,
          roles: user.roles.toPrimitives(),
          sessionGeneration: user.sessionGeneration,
          isPendingDeletion: user.isPendingDeletion()
        }
      })
    });

    return this;
  }

  failWith(error: Error): void {
    this.failure = error;
  }

  read(sessionId: string): Promise<Nullable<SessionCheck>> {
    this.reads.push(sessionId);
    if (this.failure) return Promise.reject(this.failure);

    return Promise.resolve(this.checks.get(sessionId) ?? null);
  }
}
