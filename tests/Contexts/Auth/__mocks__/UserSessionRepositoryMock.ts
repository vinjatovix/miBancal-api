import type { UserSessionPrimitives } from '../../../../src/Contexts/Auth/domain/entities/types/UserSessionPrimitives.js';
import { UserSession } from '../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import type { UserSessionRepository } from '../../../../src/Contexts/Auth/domain/repositories/interfaces/UserSessionRepository.js';
import type { UserSessionId } from '../../../../src/Contexts/Auth/domain/UserSessionId.js';
import type { Nullable } from '../../../../src/shared/domain/types/Nullable.js';

type Extension = { id: string; expiresAt: Date; at: Date };

/** Keeps the sessions in memory with the conditions of the real writes. */
export class UserSessionRepositoryMock implements UserSessionRepository {
  private readonly stored = new Map<string, UserSessionPrimitives>();
  private failure: Error | undefined;
  readonly extensions: Extension[] = [];

  hold(session: UserSession): this {
    this.stored.set(session.id, session.toPrimitives());
    return this;
  }

  failWith(error: Error): void {
    this.failure = error;
  }

  sessions(): UserSessionPrimitives[] {
    return [...this.stored.values()];
  }

  create(session: UserSession): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    this.hold(session);
    return Promise.resolve();
  }

  searchById(id: UserSessionId): Promise<Nullable<UserSession>> {
    const session = this.stored.get(id);
    return Promise.resolve(
      session === undefined ? null : UserSession.fromPrimitives(session)
    );
  }

  extend(id: UserSessionId, expiresAt: Date, at: Date): Promise<boolean> {
    this.extensions.push({ id, expiresAt, at });
    const session = this.stored.get(id);
    if (!session || session.closedAt || session.expiresAt <= at) {
      return Promise.resolve(false);
    }
    this.stored.set(id, {
      ...session,
      expiresAt: expiresAt > session.expiresAt ? expiresAt : session.expiresAt
    });
    return Promise.resolve(true);
  }

  close(id: UserSessionId, closedAt: Date): Promise<boolean> {
    const session = this.stored.get(id);
    if (!session || session.closedAt) return Promise.resolve(false);
    this.stored.set(id, { ...session, closedAt });
    return Promise.resolve(true);
  }
}
