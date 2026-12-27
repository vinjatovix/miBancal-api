import type { Binary, Db } from 'mongodb';

import { MongoPlantLikesCounterRepository } from '../../../../../src/Contexts/Agro/Plants/infrastructure/persistence/mongo/MongoPlantLikesCounterRepository.js';
import { CancelAccountPasswords } from '../../../../../src/Contexts/Auth/application/services/CancelAccountPasswords.js';
import { MarkAccountsForDeletion } from '../../../../../src/Contexts/Auth/application/services/MarkAccountsForDeletion.js';
import { ForgotPassword } from '../../../../../src/Contexts/Auth/application/useCases/ForgotPassword.js';
import { LoginUserLocal } from '../../../../../src/Contexts/Auth/application/useCases/LoginUserLocal.js';
import { ResetPassword } from '../../../../../src/Contexts/Auth/application/useCases/ResetPassword.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import { randomUserId } from '../../../../../src/Contexts/Auth/domain/UserId.js';
import { PasswordHash } from '../../../../../src/Contexts/Auth/domain/value-objects/index.js';
import { MongoAuthRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoAuthRepository.js';
import { MongoUserSessionRepository } from '../../../../../src/Contexts/Auth/infrastructure/persistence/MongoUserSessionRepository.js';
import { EraseDueAccounts } from '../../../../../src/Contexts/PersonalData/application/index.js';
import {
  MongoAuthorEraser,
  MongoOwnedRecordsEraser
} from '../../../../../src/Contexts/PersonalData/infrastructure/index.js';
import type { UnitOfWork } from '../../../../../src/Contexts/shared/application/interfaces/index.js';
import { DomainUnauthorizedException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { toMongoId } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoId.js';
import {
  EncrypterAdapter,
  type EncrypterTool
} from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { BackgroundTasksFake } from '../../../shared/__mocks__/BackgroundTasksFake.js';
import { OneTimeTokenToolMock } from '../../../shared/__mocks__/OneTimeTokenToolMock.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { AccountNotifierMock } from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { AccountSessions } from '../__fixtures__/accountSessions.js';
import { sessionOpenerWith } from '../__fixtures__/sessionOpening.js';

const HOUR_MS = 60 * 60 * 1000;
const SESSION_LIFETIME_MS = 2 * HOUR_MS;
const OLD_PASSWORD = 'Old-password-1';
const NEW_PASSWORD = 'New-password-2';

let context: DbTestContext;
let db: Db;
let authRepository: MongoAuthRepository;
let encrypter: EncrypterTool;

const storeAccount = async (
  options: { linkedToGoogle?: boolean } = {}
): Promise<User> => {
  const password = new PasswordHash(await encrypter.hash(OLD_PASSWORD));
  const user = options.linkedToGoogle
    ? UserMother.activeLinkedTo('google', 'google-id', { password })
    : UserMother.active({ password });
  await authRepository.create(user);

  return user;
};

const storedDocument = (user: User) =>
  db
    .collection<{ _id: string | Binary } & Record<string, unknown>>('users')
    .findOne({ _id: toMongoId(user.id) });

const signIn = (user: User, password: string): Promise<string> =>
  new LoginUserLocal({
    authRepository,
    encrypter,
    sessionOpener: sessionOpenerWith({
      encrypter,
      userSessionRepository: new MongoUserSessionRepository({ db })
    })
  }).run({
    email: user.email.value,
    password
  });

const eraseAt = (now: Date) =>
  new EraseDueAccounts({
    authRepository,
    ownedRecordsEraser: new MongoOwnedRecordsEraser({ db }),
    authorEraser: new MongoAuthorEraser({ db }),
    plantLikesCounterRepository: new MongoPlantLikesCounterRepository({ db }),
    unitOfWork: context.container.resolve<UnitOfWork>('unitOfWork'),
    clock: () => now,
    logger: fakeLogger(),
    sessionLifetimeMs: SESSION_LIFETIME_MS
  }).execute();

beforeAll(async () => {
  context = await createDbTestContext();
  db = context.db;
  authRepository = new MongoAuthRepository({ db });
  encrypter = new EncrypterAdapter();
});

beforeEach(async () => {
  await context.reset();
});

afterAll(async () => {
  await context.close();
});

describe('accounts of a restored database', () => {
  describe('marked for deletion', () => {
    const mark = (now: Date) =>
      new MarkAccountsForDeletion({ authRepository, clock: () => now });

    it('cannot sign in, and are erased when they are due', async () => {
      const now = new Date();
      const user = await storeAccount();
      await expect(signIn(user, OLD_PASSWORD)).resolves.toEqual(
        expect.any(String)
      );

      await expect(mark(now).execute([user.id])).resolves.toEqual([
        { userId: user.id, result: 'changed' }
      ]);

      await expect(signIn(user, OLD_PASSWORD)).rejects.toBeInstanceOf(
        DomainUnauthorizedException
      );
      await eraseAt(new Date(now.getTime() + HOUR_MS));
      await expect(storedDocument(user)).resolves.not.toBeNull();
      await eraseAt(new Date(now.getTime() + 3 * HOUR_MS));
      await expect(storedDocument(user)).resolves.toBeNull();
    });

    it('keep the time of the first request, and an unknown id does not stop the others', async () => {
      const first = new Date('2026-12-24T10:00:00.000Z');
      const [marked, unmarked] = [await storeAccount(), await storeAccount()];
      const unknown = randomUserId();
      await mark(first).execute([marked.id]);

      const again = mark(new Date());
      const ids = [marked.id, unknown, unmarked.id];

      await expect(again.countFound(ids)).resolves.toBe(2);
      await expect(again.execute(ids)).resolves.toEqual([
        { userId: marked.id, result: 'unchanged' },
        { userId: unknown, result: 'notFound' },
        { userId: unmarked.id, result: 'changed' }
      ]);
      await expect(storedDocument(marked)).resolves.toMatchObject({
        deletionRequestedAt: first
      });
    });
  });

  describe('with their password cancelled', () => {
    const cancelPasswords = (ids: string[]) =>
      new CancelAccountPasswords({
        authRepository,
        clock: () => new Date()
      }).execute(ids);

    it('lose the password without storing null, and keep the linked provider', async () => {
      const user = await storeAccount({ linkedToGoogle: true });

      await cancelPasswords([user.id]);

      const document = await storedDocument(user);
      expect(document).not.toHaveProperty('password');
      expect(document?.authMethods).toEqual([
        expect.objectContaining({ provider: 'google' })
      ]);
      expect(JSON.stringify(document)).not.toContain('null');
      await expect(signIn(user, OLD_PASSWORD)).rejects.toBeInstanceOf(
        DomainUnauthorizedException
      );
      await expect(
        authRepository.searchByProvider('google', 'google-id')
      ).resolves.toMatchObject({ id: user.id });
    });

    it('close their sessions each time, also without a password', async () => {
      const user = await storeAccount();
      const accounts = new AccountSessions(db);
      await cancelPasswords([user.id]);
      const stored = await authRepository.searchById(user.id);
      if (stored === null) throw new TypeError('The account is not stored');
      const open = await accounts.signIn(stored);
      await expect(accounts.isServed(open)).resolves.toBe(true);

      await expect(cancelPasswords([user.id])).resolves.toEqual([
        { userId: user.id, result: 'changed' }
      ]);

      await expect(accounts.isServed(open)).resolves.toBe(false);
    });

    it('get a new password by email', async () => {
      const user = await storeAccount();
      await cancelPasswords([user.id]);
      const oneTimeToken = new OneTimeTokenToolMock();
      const accountNotifier = new AccountNotifierMock();
      const backgroundTasks = new BackgroundTasksFake();

      await new ForgotPassword({
        authRepository,
        oneTimeToken,
        accountNotifier,
        backgroundTasks
      }).run({ email: user.email.value });
      await backgroundTasks.idle();
      await new ResetPassword({
        authRepository,
        encrypter,
        oneTimeToken,
        accountNotifier
      }).run({
        token: oneTimeToken.lastGenerated().token,
        password: NEW_PASSWORD,
        repeatPassword: NEW_PASSWORD
      });

      await expect(signIn(user, NEW_PASSWORD)).resolves.toEqual(
        expect.any(String)
      );
      await expect(signIn(user, OLD_PASSWORD)).rejects.toBeInstanceOf(
        DomainUnauthorizedException
      );
    });
  });
});
