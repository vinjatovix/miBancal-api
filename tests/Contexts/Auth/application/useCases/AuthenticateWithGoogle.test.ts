import {
  AuthenticateWithGoogle,
  ProviderUserResolver,
  type SessionOpener,
  TERMS_VERSION_NOT_CURRENT_MESSAGE,
  TermsOfUse
} from '../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainServiceUnavailableException,
  DomainUnauthorizedException,
  InvalidArgumentException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { GOOGLE_UNAVAILABLE_MESSAGE } from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  AccountNotifierMock,
  AuthRepositoryMock,
  EncrypterAdapterMock,
  GoogleIdTokenVerifierMock,
  UserSessionRepositoryMock
} from '../../__mocks__/index.js';
import { CURRENT_TERMS_VERSION } from '../../domain/mothers/TermsAcceptanceMother.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { sessionOpenerWith } from '../__fixtures__/sessionOpening.js';

describe('AuthenticateWithGoogle', () => {
  const request = {
    idToken: 'google-id-token',
    acceptedTermsVersion: CURRENT_TERMS_VERSION
  };

  let encrypter: EncrypterAdapterMock;
  let sessions: UserSessionRepositoryMock;
  let repository: AuthRepositoryMock;
  let verifier: GoogleIdTokenVerifierMock;
  let notifier: AccountNotifierMock;
  let resolver: ProviderUserResolver;
  let opener: SessionOpener;
  let authenticateWithGoogle: AuthenticateWithGoogle;

  beforeEach(() => {
    encrypter = new EncrypterAdapterMock({ login: true });
    repository = new AuthRepositoryMock({ find: false });
    verifier = new GoogleIdTokenVerifierMock({
      sub: 'google-sub-1',
      email: 'google-user@aa.com',
      emailVerified: true,
      name: 'Google User'
    });
    notifier = new AccountNotifierMock();
    resolver = new ProviderUserResolver({
      authRepository: repository,
      accountNotifier: notifier
    });
    sessions = new UserSessionRepositoryMock();
    opener = sessionOpenerWith({
      encrypter,
      userSessionRepository: sessions
    });
    authenticateWithGoogle = new AuthenticateWithGoogle({
      googleIdTokenVerifier: verifier,
      providerUserResolver: resolver,
      sessionOpener: opener,
      termsOfUse: new TermsOfUse({ currentTermsVersion: CURRENT_TERMS_VERSION })
    });
  });

  it('should verify the id token, resolve the Google identity and issue a token', async () => {
    const storedUser = UserMother.activeLinkedTo('google', 'google-sub-1');
    repository.setSearchByProviderResult(storedUser);
    const resolveSpy = jest.spyOn(resolver, 'resolve');
    const openSpy = jest.spyOn(opener, 'open');

    const token = await authenticateWithGoogle.run(request);

    expect(token).toEqual(expect.any(String));
    verifier.assertVerifyIdTokenHasBeenCalledWith(request.idToken);
    expect(resolveSpy).toHaveBeenCalledWith({
      provider: 'google',
      providerUserId: 'google-sub-1',
      email: 'google-user@aa.com',
      invalidAuthorizationMessage: 'Invalid Google token',
      termsVersion: CURRENT_TERMS_VERSION
    });
    expect(openSpy).toHaveBeenCalledWith(storedUser);
    expect(sessions.sessions()).toEqual([
      expect.objectContaining({ userId: storedUser.id })
    ]);
  });

  it('should refuse a terms version other than the current one before contacting Google or reading any account', async () => {
    const searchByProviderSpy = jest.spyOn(repository, 'searchByProvider');
    const searchSpy = jest.spyOn(repository, 'search');

    const result = authenticateWithGoogle.run({
      ...request,
      acceptedTermsVersion: '2026-06-01'
    });

    await expect(result).rejects.toThrow(InvalidArgumentException);
    await expect(result).rejects.toThrow(TERMS_VERSION_NOT_CURRENT_MESSAGE);
    verifier.assertNotContacted();
    expect(searchByProviderSpy).not.toHaveBeenCalled();
    expect(searchSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });

  it('should record the current terms version on the account it creates', async () => {
    repository.setSearchByProviderResult(null);
    repository.setSearchResult(null);

    await authenticateWithGoogle.run(request);

    expect(
      repository.createdUser().toPrimitives().termsAcceptance?.version
    ).toBe(CURRENT_TERMS_VERSION);
  });

  it('should throw without resolving when the Google token is invalid', async () => {
    verifier.setPayload(null);
    const resolveSpy = jest.spyOn(resolver, 'resolve');

    await expect(authenticateWithGoogle.run(request)).rejects.toThrow(
      DomainUnauthorizedException
    );
    expect(resolveSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });

  it('should throw without resolving when the Google email is not verified', async () => {
    verifier.setPayload({
      sub: 'google-sub-1',
      email: 'google-user@aa.com',
      emailVerified: false
    });
    const resolveSpy = jest.spyOn(resolver, 'resolve');

    await expect(authenticateWithGoogle.run(request)).rejects.toThrow(
      DomainUnauthorizedException
    );
    expect(resolveSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });

  it('should let an unavailable Google propagate without resolving', async () => {
    verifier.setFailure(
      new DomainServiceUnavailableException(GOOGLE_UNAVAILABLE_MESSAGE)
    );
    const resolveSpy = jest.spyOn(resolver, 'resolve');

    await expect(authenticateWithGoogle.run(request)).rejects.toThrow(
      DomainServiceUnavailableException
    );
    expect(resolveSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });
});
