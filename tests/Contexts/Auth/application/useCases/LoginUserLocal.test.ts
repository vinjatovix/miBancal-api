import { LoginUserLocal } from '../../../../../src/Contexts/Auth/application/useCases/LoginUserLocal.js';
import { DomainUnauthorizedException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { Email } from '../../../../../src/Contexts/shared/domain/valueObject/index.js';
import {
  AuthRepositoryMock,
  EncrypterAdapterMock,
  UserSessionRepositoryMock
} from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import type * as RecordedLogger from '../__fixtures__/recordedLogger.js';
import { loggedMeta, recordedLogger } from '../__fixtures__/recordedLogger.js';
import { sessionOpenerWith } from '../__fixtures__/sessionOpening.js';
import { LoginUserRequestMother } from '../mothers/index.js';

jest.mock('../../../../../src/Contexts/shared/plugins/logger.plugin.js', () =>
  jest
    .requireActual<typeof RecordedLogger>('../__fixtures__/recordedLogger.js')
    .loggerPluginMock()
);

const errorOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => undefined,
    (error: unknown) => error
  );

describe('LoginUserLocal', () => {
  let encrypter: EncrypterAdapterMock;
  let repository: AuthRepositoryMock;
  let sessions: UserSessionRepositoryMock;
  let loginUser: LoginUserLocal;

  const build = (): LoginUserLocal =>
    new LoginUserLocal({
      authRepository: repository,
      encrypter,
      sessionOpener: sessionOpenerWith({
        encrypter,
        userSessionRepository: sessions
      })
    });

  beforeEach(() => {
    encrypter = new EncrypterAdapterMock({ login: true });
    repository = new AuthRepositoryMock({ find: true });
    sessions = new UserSessionRepositoryMock();
    loginUser = build();
  });

  it('should login a valid user', async () => {
    const request = LoginUserRequestMother.random();

    await expect(loginUser.run(request)).resolves.toEqual(expect.any(String));

    repository.assertSearchHasBeenCalledWith(request.email);
    encrypter.assertCompareHasBeenCalledWith(
      request.password,
      expect.any(String) as string
    );
  });

  it.each([
    ['the account does not exist', () => null],
    ['the account has no password', () => UserMother.googleOnly()]
  ])(
    'should refuse with the cost of a password check when %s',
    async (_case, found) => {
      repository.setSearchResult(found());
      const compareSpy = jest.spyOn(encrypter, 'compare');
      const request = LoginUserRequestMother.random();

      await expect(loginUser.run(request)).rejects.toThrow(
        DomainUnauthorizedException
      );

      encrypter.assertSimulateCompareHasBeenCalledWith(request.password);
      expect(compareSpy).not.toHaveBeenCalled();
    }
  );

  it('should throw an error when the password is invalid', async () => {
    encrypter = new EncrypterAdapterMock({ login: false });
    loginUser = build();
    const request = LoginUserRequestMother.random();

    await expect(loginUser.run(request)).rejects.toThrow(`Invalid credentials`);
  });

  it('should refuse an unvalidated email with the same answer as a wrong password, after checking the password', async () => {
    const request = LoginUserRequestMother.random();
    repository.setSearchResult(
      UserMother.pending({ email: new Email(request.email) })
    );
    const compareSpy = jest.spyOn(encrypter, 'compare');

    const refused = await errorOf(loginUser.run(request));

    expect(refused).toBeInstanceOf(DomainUnauthorizedException);
    expect(compareSpy).toHaveBeenCalledTimes(1);
    encrypter = new EncrypterAdapterMock({ login: false });
    expect(refused).toEqual(await errorOf(build().run(request)));
  });

  it('should refuse an account waiting to be deleted with the same answer as a wrong password, after checking the password', async () => {
    const request = LoginUserRequestMother.random();
    repository.setSearchResult(
      UserMother.pendingDeletion(
        UserMother.active({ email: new Email(request.email) })
      )
    );
    const compareSpy = jest.spyOn(encrypter, 'compare');

    const refused = await errorOf(loginUser.run(request));

    expect(refused).toBeInstanceOf(DomainUnauthorizedException);
    expect(compareSpy).toHaveBeenCalledTimes(1);
    encrypter = new EncrypterAdapterMock({ login: false });
    expect(refused).toEqual(await errorOf(build().run(request)));
  });

  it('should open one session of the account and answer its token', async () => {
    const request = LoginUserRequestMother.random();
    const user = UserMother.active({ email: new Email(request.email) });
    repository.setSearchResult(user);
    encrypter.setSignedToken('the-token');

    await expect(loginUser.run(request)).resolves.toBe('the-token');

    const [session, ...others] = sessions.sessions();
    expect(others).toEqual([]);
    expect(session?.userId).toBe(user.id);
    expect(encrypter.onlySigned().claims.sid).toBe(session?.id);
  });

  it('should not say that the user signed in when the session was not stored', async () => {
    sessions.failWith(new TypeError('The database does not answer'));
    recordedLogger.info.mockClear();

    await expect(
      loginUser.run(LoginUserRequestMother.random())
    ).rejects.toThrow(TypeError);

    expect(recordedLogger.info).not.toHaveBeenCalled();
  });

  it.each([
    [
      'the password is wrong',
      (): void => {
        encrypter = new EncrypterAdapterMock({ login: false });
      }
    ],
    ['the account does not exist', (): void => repository.setSearchResult(null)]
  ])('should open no session when %s', async (_case, arrange) => {
    arrange();

    await expect(build().run(LoginUserRequestMother.random())).rejects.toThrow(
      DomainUnauthorizedException
    );

    expect(sessions.sessions()).toEqual([]);
  });

  it('should name the user by id alone in the sign-in log', async () => {
    const request = LoginUserRequestMother.random();
    const user = UserMother.active({ email: new Email(request.email) });
    repository.setSearchResult(user);
    recordedLogger.info.mockClear();

    await loginUser.run(request);

    expect(loggedMeta('User logged in')).toEqual({
      userId: user.id,
      provider: 'local'
    });
  });
});
