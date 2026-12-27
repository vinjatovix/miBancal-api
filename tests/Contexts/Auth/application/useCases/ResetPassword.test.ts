import { ResetPassword } from '../../../../../src/Contexts/Auth/application/useCases/ResetPassword.js';
import type { UserPrimitives } from '../../../../../src/Contexts/Auth/domain/entities/types/UserPrimitives.js';
import { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import { InvalidEmailTokenException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import {
  DomainConflictException,
  InvalidArgumentException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { OneTimeTokenToolMock } from '../../../shared/__mocks__/OneTimeTokenToolMock.js';
import {
  AccountNotifierMock,
  AuthRepositoryMock,
  EncrypterAdapterMock,
  MOCK_PASSWORD_HASH
} from '../../__mocks__/index.js';
import { EmailTokenMother } from '../../domain/mothers/EmailTokenMother.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import type * as RecordedLogger from '../__fixtures__/recordedLogger.js';
import { loggedMeta, recordedLogger } from '../__fixtures__/recordedLogger.js';

jest.mock('../../../../../src/Contexts/shared/plugins/logger.plugin.js', () =>
  jest
    .requireActual<typeof RecordedLogger>('../__fixtures__/recordedLogger.js')
    .loggerPluginMock()
);

const NEW_PASSWORD = 'NewPassword1!';

describe('ResetPassword', () => {
  let repository: AuthRepositoryMock;
  let encrypter: EncrypterAdapterMock;
  let oneTimeToken: OneTimeTokenToolMock;
  let notifier: AccountNotifierMock;
  let resetPassword: ResetPassword;
  let token: string;
  let tokenHash: string;

  const runWithNewPassword = (): Promise<void> =>
    resetPassword.run({
      token,
      password: NEW_PASSWORD,
      repeatPassword: NEW_PASSWORD
    });

  /** The hash of the new password is the one stored, top level and local. */
  const expectNewPasswordStored = (updatedTo: UserPrimitives): void => {
    encrypter.assertHashHasBeenCalledWith(NEW_PASSWORD);
    expect(updatedTo.password).toBe(MOCK_PASSWORD_HASH);
    expect(
      updatedTo.authMethods?.find((method) => method.provider === 'local')
        ?.password
    ).toBe(MOCK_PASSWORD_HASH);
  };

  beforeEach(() => {
    repository = new AuthRepositoryMock();
    encrypter = new EncrypterAdapterMock();
    oneTimeToken = new OneTimeTokenToolMock();
    notifier = new AccountNotifierMock();
    resetPassword = new ResetPassword({
      authRepository: repository,
      encrypter,
      oneTimeToken,
      accountNotifier: notifier
    });
    ({ token, tokenHash } = oneTimeToken.generate());
  });

  it('should store the new password of an active account, use up the token and send a notice', async () => {
    const user = UserMother.activeWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    repository.setSearchByEmailTokenResult(user);

    await runWithNewPassword();

    repository.assertSearchByEmailTokenHasBeenCalledWith(
      'passwordReset',
      tokenHash
    );
    const [, updatedTo] = repository.lastUpdate();
    expectNewPasswordStored(updatedTo);
    expect(updatedTo.emailValidated).toBe(true);
    expect(updatedTo).not.toHaveProperty('emailTokens');
    notifier.assertPasswordChangedSentTo(user.email);
  });

  it('should add a local password to a Google-only account and keep its Google identity', async () => {
    const providerUserId = 'google-sub-reset';
    const user = UserMother.googleOnlyWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash }),
      providerUserId
    );
    repository.setSearchByEmailTokenResult(user);

    await runWithNewPassword();

    const [, updatedTo] = repository.lastUpdate();
    expectNewPasswordStored(updatedTo);
    expect(updatedTo.authMethods).toHaveLength(2);
    expect(updatedTo.authMethods).toContainEqual(
      expect.objectContaining({ provider: 'google', providerUserId })
    );
    notifier.assertPasswordChangedSentTo(user.email);
  });

  it('should validate a pending account, replace its password and drop its activation token', async () => {
    const user = UserMother.pendingWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    repository.setSearchByEmailTokenResult(user);

    await runWithNewPassword();

    const [, updatedTo] = repository.lastUpdate();
    expectNewPasswordStored(updatedTo);
    expect(updatedTo.emailValidated).toBe(true);
    expect(updatedTo).not.toHaveProperty('emailTokens');
    notifier.assertPasswordChangedSentTo(user.email);
  });

  it.each([
    ['breaks the password rules', 'weak', 'weak'],
    ['does not match its confirmation', NEW_PASSWORD, 'DifferentPassword1!']
  ])(
    'should refuse a password that %s before looking the token up',
    async (_case, password, repeatPassword) => {
      const searchSpy = jest.spyOn(repository, 'searchByEmailToken');

      await expect(
        resetPassword.run({ token, password, repeatPassword })
      ).rejects.toThrow(InvalidArgumentException);

      expect(searchSpy).not.toHaveBeenCalled();
      repository.assertNotWritten();
      notifier.assertNothingSent();
    }
  );

  it.each([
    ['no account holds the reset token', () => null],
    [
      'the reset token expired',
      () =>
        UserMother.activeWithResetToken(
          EmailTokenMother.passwordReset({
            tokenHash,
            expiresAt: new Date(Date.now() - 1000)
          })
        )
    ],
    ['the account found no longer holds that token', () => UserMother.active()]
  ])('should refuse when %s, writing nothing', async (_case, found) => {
    repository.setSearchByEmailTokenResult(found());

    await expect(runWithNewPassword()).rejects.toThrow(
      InvalidEmailTokenException
    );

    repository.assertNotWritten();
    notifier.assertNothingSent();
  });

  it('should refuse the loser of two concurrent resets and send no notice', async () => {
    const user = UserMother.activeWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    jest
      .spyOn(repository, 'searchByEmailToken')
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(null);
    repository.setUpdateOutcomes('stale');

    await expect(runWithNewPassword()).rejects.toThrow(
      InvalidEmailTokenException
    );

    expect(repository.updateCount()).toBe(1);
    notifier.assertNothingSent();
  });

  const storeWithResetToken = (): User => {
    const user = UserMother.activeWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    jest
      .spyOn(repository, 'searchByEmailToken')
      .mockImplementation(() =>
        Promise.resolve(User.fromPrimitives(user.toPrimitives()))
      );

    return user;
  };

  it('should reset after another change got ahead, hashing and notifying once', async () => {
    const user = storeWithResetToken();
    repository.setUpdateOutcomes('stale', 'written');
    const hashSpy = jest.spyOn(encrypter, 'hash');
    recordedLogger.info.mockClear();

    await runWithNewPassword();

    expect(repository.updateCount()).toBe(2);
    expect(hashSpy).toHaveBeenCalledTimes(1);
    notifier.assertPasswordChangedSentTo(user.email);
    expect(recordedLogger.info).toHaveBeenCalledTimes(2);
  });

  it('should answer a conflict when other changes keep getting ahead', async () => {
    storeWithResetToken();
    repository.setUpdateOutcomes('stale', 'stale', 'stale');

    await expect(runWithNewPassword()).rejects.toThrow(DomainConflictException);

    notifier.assertNothingSent();
  });

  it('should close every session', async () => {
    const user = storeWithResetToken();
    recordedLogger.info.mockClear();

    await runWithNewPassword();

    expect(repository.lastUpdate()[1].sessionGeneration).toEqual({ number: 1 });
    expect(loggedMeta('Sessions closed')).toEqual({
      userId: user.id,
      cause: 'passwordReset'
    });
  });

  it('validates password with PlainPassword and passes validated value to encrypter', async () => {
    const user = UserMother.activeWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    repository.setSearchByEmailTokenResult(user);

    await resetPassword.run({
      token,
      password: NEW_PASSWORD,
      repeatPassword: NEW_PASSWORD
    });

    encrypter.assertHashHasBeenCalledWith(NEW_PASSWORD);
  });

  it('should name the user by id alone in the reset log', async () => {
    const user = UserMother.activeWithResetToken(
      EmailTokenMother.passwordReset({ tokenHash })
    );
    repository.setSearchByEmailTokenResult(user);
    recordedLogger.info.mockClear();

    await runWithNewPassword();

    expect(loggedMeta('Password reset')).toEqual({ userId: user.id });
  });
});
