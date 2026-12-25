import type { Db } from 'mongodb';

import {
  AuthenticateSession,
  RefreshToken,
  RequestAccountDeletion,
  ResetPassword,
  SignOut,
  SignOutAll,
  UpdatePasswordLocal,
  type CurrentSession
} from '../../../../../src/Contexts/Auth/application/index.js';
import { SessionTokenSigner } from '../../../../../src/Contexts/Auth/application/services/index.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import { PasswordHash } from '../../../../../src/Contexts/Auth/domain/value-objects/index.js';
import { MongoAuthRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { MongoSessionCheckReader } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoSessionCheckReader.js';
import { MongoUserSessionRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoUserSessionRepository.js';
import { EncrypterAdapter } from '../../../../../src/Contexts/shared/plugins/index.js';
import { OneTimeTokenToolMock } from '../../../shared/__mocks__/OneTimeTokenToolMock.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { AccountNotifierMock } from '../../__mocks__/index.js';
import { EmailTokenMother } from '../../domain/mothers/EmailTokenMother.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { SESSION_LIFETIME_MS } from '../../domain/mothers/UserSessionMother.js';
import { sessionOpenerWith } from './sessionOpening.js';

export const OLD_PASSWORD = 'Old-password-1';
export const NEW_PASSWORD = 'New-password-2';

export type SignedIn = CurrentSession & {
  token: string;
  tokenExpiresAt: Date;
};

const now = (): Date => new Date();

/** The use cases of the sessions of an account over a real database. */
export class AccountSessions {
  readonly authRepository: MongoAuthRepository;
  readonly userSessionRepository: MongoUserSessionRepository;
  private readonly db: Db;
  private readonly encrypter = new EncrypterAdapter();
  private readonly oneTimeToken = new OneTimeTokenToolMock();

  constructor(db: Db) {
    this.db = db;
    this.authRepository = new MongoAuthRepository({ db });
    this.userSessionRepository = new MongoUserSessionRepository({ db });
  }

  async storeAccount(): Promise<User> {
    const user = UserMother.active({
      password: new PasswordHash(await this.encrypter.hash(OLD_PASSWORD))
    });
    await this.authRepository.create(user);

    return user;
  }

  async storeAccountWithResetToken(): Promise<{ user: User; token: string }> {
    const { token, tokenHash } = this.oneTimeToken.generate();
    const user = UserMother.activeWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    await this.authRepository.create(user);

    return { user, token };
  }

  /** `user` can be older than the stored account, as in a slow sign-in. */
  async signIn(user: User): Promise<SignedIn> {
    const token = await sessionOpenerWith({
      encrypter: this.encrypter,
      userSessionRepository: this.userSessionRepository
    }).open(user);
    const claims = await this.encrypter.verifyToken(token);

    return {
      token,
      userId: user.id,
      sessionId: String(claims?.sid),
      tokenExpiresAt: new Date(Number(claims?.exp) * 1000)
    };
  }

  async isServed({ token }: Pick<SignedIn, 'token'>): Promise<boolean> {
    const { rejection } = await new AuthenticateSession({
      encrypter: this.encrypter,
      sessionCheckReader: new MongoSessionCheckReader({ db: this.db }),
      sessionClock: now
    }).execute(token);

    return rejection === undefined;
  }

  changePassword({ userId, sessionId }: SignedIn): Promise<void> {
    return new UpdatePasswordLocal({
      authRepository: this.authRepository,
      userSessionRepository: this.userSessionRepository,
      encrypter: this.encrypter
    }).run(
      {
        oldPassword: OLD_PASSWORD,
        password: NEW_PASSWORD,
        repeatPassword: NEW_PASSWORD
      },
      { userId, sessionId }
    );
  }

  resetPassword(token: string): Promise<void> {
    return new ResetPassword({
      authRepository: this.authRepository,
      encrypter: this.encrypter,
      oneTimeToken: this.oneTimeToken,
      accountNotifier: new AccountNotifierMock()
    }).run({ token, password: NEW_PASSWORD, repeatPassword: NEW_PASSWORD });
  }

  renew({ userId, sessionId, tokenExpiresAt }: SignedIn): Promise<string> {
    return new RefreshToken({
      authRepository: this.authRepository,
      userSessionRepository: this.userSessionRepository,
      sessionTokenSigner: new SessionTokenSigner({ encrypter: this.encrypter }),
      sessionClock: now,
      sessionLifetimeMs: SESSION_LIFETIME_MS
    }).run({ userId, sessionId, tokenExpiresAt });
  }

  signOut({ userId, sessionId }: SignedIn): Promise<void> {
    return new SignOut({
      userSessionRepository: this.userSessionRepository,
      sessionClock: now,
      logger: fakeLogger()
    }).execute({ userId, sessionId });
  }

  signOutAll(userId: string): Promise<void> {
    return new SignOutAll({
      authRepository: this.authRepository,
      sessionClock: now,
      logger: fakeLogger()
    }).execute({ userId });
  }

  requestDeletion(userId: string): Promise<void> {
    return new RequestAccountDeletion({
      authRepository: this.authRepository,
      clock: now,
      logger: fakeLogger()
    }).execute({ userId });
  }

  /** Runs `change` once, after the next read of the account and before its write. */
  beforeNextWrite(change: () => Promise<void>): void {
    const update = this.authRepository.update.bind(this.authRepository);
    jest
      .spyOn(this.authRepository, 'update')
      .mockImplementationOnce(async (before, after) => {
        await change();
        return update(before, after);
      });
  }

  /** Runs `change` once, after the renewal read the session and before it extends it. */
  beforeNextExtension(change: () => Promise<void>): void {
    const extend = this.userSessionRepository.extend.bind(
      this.userSessionRepository
    );
    jest
      .spyOn(this.userSessionRepository, 'extend')
      .mockImplementationOnce(async (id, expiresAt, at) => {
        await change();
        return extend(id, expiresAt, at);
      });
  }
}
