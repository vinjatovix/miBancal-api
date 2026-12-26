import type { CurrentSession } from '../../../../../src/Contexts/Auth/application/interfaces/index.js';
import { UpdatePasswordLocal } from '../../../../../src/Contexts/Auth/application/useCases/UpdatePasswordLocal.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import type { UserSession } from '../../../../../src/Contexts/Auth/domain/entities/UserSession.js';
import { InvalidSessionException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import {
  DomainConflictException,
  DomainUnauthorizedException,
  InvalidArgumentException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { random } from '../../../shared/fixtures/index.js';
import { AuthRepositoryMock } from '../../__mocks__/AuthRepositoryMock.js';
import { EncrypterAdapterMock } from '../../__mocks__/EncrypterAdapterMock.js';
import { UserSessionRepositoryMock } from '../../__mocks__/UserSessionRepositoryMock.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { UserSessionMother } from '../../domain/mothers/UserSessionMother.js';
import type * as RecordedLogger from '../__fixtures__/recordedLogger.js';
import { loggedMeta, recordedLogger } from '../__fixtures__/recordedLogger.js';

jest.mock('../../../../../src/Contexts/shared/plugins/logger.plugin.js', () =>
  jest
    .requireActual<typeof RecordedLogger>('../__fixtures__/recordedLogger.js')
    .loggerPluginMock()
);

const PAYLOAD = {
  password: 'Sup3rSecretPassword%',
  repeatPassword: 'Sup3rSecretPassword%',
  oldPassword: 'OldSup3rSecretPassword.'
};

describe('UpdatePasswordLocal', () => {
  let encrypter: EncrypterAdapterMock;
  let repository: AuthRepositoryMock;
  let updatePassword: UpdatePasswordLocal;

  let sessions: UserSessionRepositoryMock;
  let storedUser: User;
  let session: UserSession;
  let currentSession: CurrentSession;

  const build = (): UpdatePasswordLocal =>
    new UpdatePasswordLocal({
      authRepository: repository,
      userSessionRepository: sessions,
      encrypter
    });

  beforeEach(() => {
    encrypter = new EncrypterAdapterMock({ login: true });
    repository = new AuthRepositoryMock();
    storedUser = UserMother.active();
    repository.setSearchByIdResult(storedUser);
    session = UserSessionMother.of(storedUser);
    sessions = new UserSessionRepositoryMock().hold(session);
    currentSession = { userId: storedUser.id, sessionId: session.id };
    recordedLogger.info.mockClear();
    updatePassword = build();
  });

  it.each([
    [
      'the account does not exist',
      (): void => repository.setSearchByIdResult(null)
    ],
    [
      'the session does not exist',
      (): void => {
        currentSession = { ...currentSession, sessionId: random.uuid() };
      }
    ],
    [
      'the account closed the session meanwhile',
      (): void =>
        repository.setSearchByIdResult(
          UserMother.withSessionGeneration({ number: 1 }, storedUser)
        )
    ]
  ])('should refuse like a bad token when %s', async (_case, arrange) => {
    arrange();

    await expect(updatePassword.run(PAYLOAD, currentSession)).rejects.toThrow(
      InvalidSessionException
    );
    repository.assertNotWritten();
  });

  it('should reject a weak new password before looking up the user', async () => {
    const searchSpy = jest.spyOn(repository, 'searchById');

    await expect(
      updatePassword.run(
        { ...PAYLOAD, password: 'weak', repeatPassword: 'weak' },
        currentSession
      )
    ).rejects.toThrow(InvalidArgumentException);

    expect(searchSpy).not.toHaveBeenCalled();
  });

  it('should throw an error when the password is invalid', async () => {
    encrypter = new EncrypterAdapterMock({ login: false });
    updatePassword = build();

    await expect(updatePassword.run(PAYLOAD, currentSession)).rejects.toThrow(
      DomainUnauthorizedException
    );
    repository.assertNotWritten();
  });

  it('should throw an error when the password does not match', async () => {
    const request = {
      ...PAYLOAD,
      repeatPassword: 'differentPassword'
    };

    await expect(updatePassword.run(request, currentSession)).rejects.toThrow(
      InvalidArgumentException
    );
  });

  it('should throw an error when the password is the same as the old one', async () => {
    const request = {
      password: PAYLOAD.oldPassword,
      repeatPassword: PAYLOAD.oldPassword,
      oldPassword: PAYLOAD.oldPassword
    };

    await expect(updatePassword.run(request, currentSession)).rejects.toThrow(
      InvalidArgumentException
    );
  });

  it('should change the password of the stored user', async () => {
    const before = storedUser.toPrimitives();

    expect(await updatePassword.run(PAYLOAD, currentSession)).toBeUndefined();

    const [updatedFrom, updatedTo] = repository.lastUpdate();
    expect(updatedFrom).toEqual(before);
    expect(updatedTo.password).not.toBe(before.password);
    expect(updatedTo.authMethods).toEqual([
      { ...before.authMethods[0], password: updatedTo.password }
    ]);
    expect(updatedTo.metadata).toEqual(
      expect.objectContaining({
        createdAt: before.metadata.createdAt,
        createdBy: before.metadata.createdBy,
        updatedBy: storedUser.username.value
      })
    );
    encrypter.assertHashHasBeenCalledWith(PAYLOAD.password);
  });

  it('should answer a conflict and log nothing when the account changed meanwhile', async () => {
    repository.setUpdateOutcomes('stale');

    await expect(updatePassword.run(PAYLOAD, currentSession)).rejects.toThrow(
      DomainConflictException
    );

    expect(recordedLogger.info).not.toHaveBeenCalled();
  });

  it('should name the user by id alone in the password log', async () => {
    await updatePassword.run(PAYLOAD, currentSession);

    expect(loggedMeta('Password updated')).toEqual({ userId: storedUser.id });
  });

  it('should close every session but the current one', async () => {
    await updatePassword.run(PAYLOAD, currentSession);

    expect(repository.lastUpdate()[1].sessionGeneration).toEqual({
      number: 1,
      exemptSessionId: session.id
    });
    expect(loggedMeta('Sessions closed')).toEqual({
      userId: storedUser.id,
      cause: 'passwordChange'
    });
  });
});
