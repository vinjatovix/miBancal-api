import {
  AuthenticateWithGithub,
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
import { GITHUB_UNAVAILABLE_MESSAGE } from '../../../../../src/Contexts/shared/plugins/index.js';
import {
  AccountNotifierMock,
  AuthRepositoryMock,
  EncrypterAdapterMock,
  GithubIdentityProviderMock,
  UserSessionRepositoryMock
} from '../../__mocks__/index.js';
import { CURRENT_TERMS_VERSION } from '../../domain/mothers/TermsAcceptanceMother.js';
import { sessionOpenerWith } from '../__fixtures__/sessionOpening.js';

const IDENTITY = { userId: '1234567', email: 'github.new@aa.com' };

describe('AuthenticateWithGithub', () => {
  const request = {
    code: 'github-code',
    codeVerifier: 'pkce-verifier',
    acceptedTermsVersion: CURRENT_TERMS_VERSION
  };

  let encrypter: EncrypterAdapterMock;
  let sessions: UserSessionRepositoryMock;
  let repository: AuthRepositoryMock;
  let provider: GithubIdentityProviderMock;
  let notifier: AccountNotifierMock;
  let resolver: ProviderUserResolver;
  let opener: SessionOpener;
  let authenticateWithGithub: AuthenticateWithGithub;

  beforeEach(() => {
    encrypter = new EncrypterAdapterMock({ login: true });
    repository = new AuthRepositoryMock({ find: false });
    provider = new GithubIdentityProviderMock(IDENTITY);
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
    authenticateWithGithub = new AuthenticateWithGithub({
      githubIdentityProvider: provider,
      providerUserResolver: resolver,
      sessionOpener: opener,
      termsOfUse: new TermsOfUse({ currentTermsVersion: CURRENT_TERMS_VERSION })
    });
  });

  it('should fetch the identity, create the account through the resolver and issue a token', async () => {
    repository.setSearchByProviderResult(null);
    repository.setSearchResult(null);
    const resolveSpy = jest.spyOn(resolver, 'resolve');

    const token = await authenticateWithGithub.run(request);

    expect(token).toEqual(expect.any(String));
    provider.assertFetchIdentityHasBeenCalledWith(
      request.code,
      request.codeVerifier
    );
    expect(resolveSpy).toHaveBeenCalledWith({
      provider: 'github',
      providerUserId: IDENTITY.userId,
      email: IDENTITY.email,
      invalidAuthorizationMessage: 'Invalid GitHub authorization',
      termsVersion: CURRENT_TERMS_VERSION
    });
    const created = repository.createdUser();
    expect(created.email.value).toBe(IDENTITY.email);
    expect(created.emailValidated).toBe(true);
    expect(created.toPrimitives()).not.toHaveProperty('password');
    expect(created.authMethods.map((method) => method.toPrimitives())).toEqual([
      expect.objectContaining({
        provider: 'github',
        providerUserId: IDENTITY.userId
      })
    ]);
    expect(created.toPrimitives().termsAcceptance?.version).toBe(
      CURRENT_TERMS_VERSION
    );
    expect(sessions.sessions()).toEqual([
      expect.objectContaining({ userId: created.id })
    ]);
    notifier.assertNothingSent();
  });

  it('should refuse a terms version other than the current one before contacting GitHub or reading any account', async () => {
    const searchByProviderSpy = jest.spyOn(repository, 'searchByProvider');
    const searchSpy = jest.spyOn(repository, 'search');

    const result = authenticateWithGithub.run({
      ...request,
      acceptedTermsVersion: '2026-06-01'
    });

    await expect(result).rejects.toThrow(InvalidArgumentException);
    await expect(result).rejects.toThrow(TERMS_VERSION_NOT_CURRENT_MESSAGE);
    provider.assertNotContacted();
    expect(searchByProviderSpy).not.toHaveBeenCalled();
    expect(searchSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });

  it('should map a null identity to a 401 without writing', async () => {
    provider.setIdentity(null);
    const resolveSpy = jest.spyOn(resolver, 'resolve');

    const result = authenticateWithGithub.run(request);

    await expect(result).rejects.toThrow(DomainUnauthorizedException);
    await expect(result).rejects.toThrow('Invalid GitHub authorization');
    expect(resolveSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });

  it('should let an unavailable GitHub bubble as a 503 without writing', async () => {
    provider.setFailure(
      new DomainServiceUnavailableException(GITHUB_UNAVAILABLE_MESSAGE)
    );
    const resolveSpy = jest.spyOn(resolver, 'resolve');

    await expect(authenticateWithGithub.run(request)).rejects.toThrow(
      DomainServiceUnavailableException
    );
    expect(resolveSpy).not.toHaveBeenCalled();
    repository.assertNotWritten();
  });
});
