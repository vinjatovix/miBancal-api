import { SYSTEM_ACTOR } from '../../../../../src/Contexts/Agro/Reminders/domain/systemActor.js';
import {
  CONCURRENT_CHANGE_MESSAGE,
  ProviderUserResolver,
  USER_NOT_CREATED_MESSAGE
} from '../../../../../src/Contexts/Auth/application/index.js';
import {
  DomainConflictException,
  DomainUnauthorizedException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  AccountNotifierMock,
  AuthRepositoryMock
} from '../../__mocks__/index.js';
import { CURRENT_TERMS_VERSION } from '../../domain/mothers/TermsAcceptanceMother.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import type * as RecordedLogger from '../__fixtures__/recordedLogger.js';
import { loggedMeta, recordedLogger } from '../__fixtures__/recordedLogger.js';

jest.mock('../../../../../src/Contexts/shared/plugins/logger.plugin.js', () =>
  jest
    .requireActual<typeof RecordedLogger>('../__fixtures__/recordedLogger.js')
    .loggerPluginMock()
);

const CASES = [
  {
    provider: 'google' as const,
    providerUserId: 'provider-sub-1',
    invalidAuthorizationMessage: 'Invalid Google token'
  },
  {
    provider: 'github' as const,
    providerUserId: '1234567',
    invalidAuthorizationMessage: 'Invalid GitHub authorization'
  }
];

describe('ProviderUserResolver', () => {
  let repository: AuthRepositoryMock;
  let notifier: AccountNotifierMock;
  let resolver: ProviderUserResolver;

  beforeEach(() => {
    repository = new AuthRepositoryMock({ find: false });
    notifier = new AccountNotifierMock();
    resolver = new ProviderUserResolver({
      authRepository: repository,
      accountNotifier: notifier
    });
  });

  describe.each(CASES)(
    'for $provider',
    ({ provider, providerUserId, invalidAuthorizationMessage }) => {
      const request = {
        provider,
        providerUserId,
        email: 'resolve-user@aa.com',
        invalidAuthorizationMessage,
        termsVersion: CURRENT_TERMS_VERSION
      };

      it('should return the account matched by provider id, without writing or emailing', async () => {
        const stored = UserMother.activeLinkedTo(provider, providerUserId);
        repository.setSearchByProviderResult(stored);
        const searchSpy = jest.spyOn(repository, 'search');

        const result = await resolver.resolve(request);

        expect(result).toBe(stored);
        repository.assertSearchByProviderHasBeenCalledWith(
          provider,
          providerUserId
        );
        expect(searchSpy).not.toHaveBeenCalled();
        repository.assertNotWritten();
        notifier.assertNothingSent();
      });

      it('should match the account by provider id even when the provider email changed', async () => {
        const stored = UserMother.activeLinkedTo(provider, providerUserId);
        repository.setSearchByProviderResult(stored);
        const searchSpy = jest.spyOn(repository, 'search');

        const result = await resolver.resolve({
          ...request,
          email: 'changed-at-provider@aa.com'
        });

        expect(result).toBe(stored);
        expect(searchSpy).not.toHaveBeenCalled();
        repository.assertNotWritten();
        notifier.assertNothingSent();
      });

      it('should refuse the account matched by provider id while it waits to be deleted', async () => {
        repository.setSearchByProviderResult(
          UserMother.pendingDeletion(
            UserMother.activeLinkedTo(provider, providerUserId)
          )
        );

        const result = resolver.resolve(request);

        await expect(result).rejects.toThrow(DomainUnauthorizedException);
        await expect(result).rejects.toThrow(invalidAuthorizationMessage);
        repository.assertNotWritten();
        notifier.assertNothingSent();
      });

      describe('the log entry', () => {
        beforeEach(() => {
          recordedLogger.info.mockClear();
          repository.setSearchByProviderResult(null);
        });

        it('should name a signed-in user by id alone', async () => {
          const stored = UserMother.activeLinkedTo(provider, providerUserId);
          repository.setSearchByProviderResult(stored);

          await resolver.resolve(request);

          expect(loggedMeta('User logged in')).toEqual({
            userId: stored.id,
            provider
          });
        });

        it('should name a linked user by id alone', async () => {
          const active = UserMother.active();
          repository.setSearchResult(active);

          await resolver.resolve({ ...request, email: active.email.value });

          expect(loggedMeta('Authentication provider linked')).toEqual({
            userId: active.id,
            provider
          });
        });

        it('should name a created user by id alone', async () => {
          repository.setSearchResult(null);

          await resolver.resolve(request);

          expect(loggedMeta('User created')).toEqual({
            userId: repository.createdUser().id,
            provider
          });
        });
      });
      describe('when no account has the provider id', () => {
        beforeEach(() => {
          repository.setSearchByProviderResult(null);
        });

        it('should create a validated account with the first free username, the provider linked and no password', async () => {
          repository.setSearchResult(null);

          const result = await resolver.resolve({
            ...request,
            email: 'newuser@aa.com'
          });

          const created = repository.createdUser();
          expect(created.emailValidated).toBe(true);
          expect(created.toPrimitives()).not.toHaveProperty('password');
          expect(
            created.authMethods.map((method) => method.toPrimitives())
          ).toEqual([expect.objectContaining({ provider, providerUserId })]);
          expect(created.username.value).toBe('newuser');
          expect(result).toBe(created);
          notifier.assertNothingSent();
        });

        it('should record the accepted terms at the creation time of the new account', async () => {
          repository.setSearchResult(null);

          await resolver.resolve(request);

          const created = repository.createdUser().toPrimitives();
          expect(created.termsAcceptance).toEqual({
            version: CURRENT_TERMS_VERSION,
            acceptedAt: created.metadata.createdAt
          });
        });

        it('should keep the terms acceptance of an account linked by email', async () => {
          const active = UserMother.withTermsAcceptance(UserMother.active());
          const before = active.toPrimitives();
          repository.setSearchResult(active);

          await resolver.resolve({
            ...request,
            email: active.email.value,
            termsVersion: 'another-version'
          });

          const [, to] = repository.lastUpdate();
          expect(to.termsAcceptance).toEqual(before.termsAcceptance);
        });

        it('should add no terms acceptance to an account linked by email that had none', async () => {
          const legacy = UserMother.withoutTermsAcceptance(UserMother.active());
          repository.setSearchResult(legacy);

          await resolver.resolve({ ...request, email: legacy.email.value });

          const [, to] = repository.lastUpdate();
          expect(to).not.toHaveProperty('termsAcceptance');
        });

        it('should try another username starting with the base when it is taken', async () => {
          repository.setSearchResult(null);
          repository.setCreateOutcomes('usernameTaken');

          await resolver.resolve({ ...request, email: 'newuser@aa.com' });

          const [first, second] = repository
            .createdUsers()
            .map((user) => user.username.value);
          expect(first).toBe('newuser');
          expect(second).toMatch(/^newuser\d{4}$/);
        });

        it('should never give the name that the app signs with', async () => {
          repository.setSearchResult(null);

          await resolver.resolve({
            ...request,
            email: `${SYSTEM_ACTOR}@aa.com`
          });

          expect(
            repository.createdUsers().map((user) => user.username.value)
          ).toEqual([expect.stringMatching(/^system\d{4}$/)]);
        });

        it('should answer a conflict without creating when every username is taken', async () => {
          repository.setSearchResult(null);
          repository.setCreateOutcomes(
            'usernameTaken',
            'usernameTaken',
            'usernameTaken',
            'usernameTaken',
            'usernameTaken'
          );

          const result = resolver.resolve(request);

          await expect(result).rejects.toThrow(DomainConflictException);
          await expect(result).rejects.toThrow(USER_NOT_CREATED_MESSAGE);
          expect(repository.createdUsers()).toHaveLength(5);
        });

        it('should sign in to the account a concurrent request created, re-resolving once', async () => {
          const winner = UserMother.activeLinkedTo(provider, providerUserId);
          repository.setSearchResult(null);
          repository.setCreateOutcomes('emailTaken');
          repository.setSearchByProviderResults(null, winner);

          const result = await resolver.resolve(request);

          expect(result).toBe(winner);
          expect(repository.createdUsers()).toHaveLength(1);
          expect(repository.updateCount()).toBe(0);
        });

        it('should answer a conflict after losing the creation race twice', async () => {
          repository.setSearchResult(null);
          repository.setCreateOutcomes('emailTaken', 'emailTaken');

          const result = resolver.resolve(request);

          await expect(result).rejects.toThrow(DomainConflictException);
          await expect(result).rejects.toThrow(CONCURRENT_CHANGE_MESSAGE);
          expect(repository.createdUsers()).toHaveLength(2);
        });

        it('should secure a pending account: validated, no password, only the provider method and no email', async () => {
          const pending = UserMother.pending();
          const before = pending.toPrimitives();
          repository.setSearchResult(pending);

          await resolver.resolve({ ...request, email: pending.email.value });

          const [from, to] = repository.lastUpdate();
          expect(from).toEqual(before);
          expect(to.emailValidated).toBe(true);
          expect(to).not.toHaveProperty('password');
          expect(to).not.toHaveProperty('emailTokens');
          expect(to.authMethods.map(({ provider: p }) => p)).toEqual([
            provider
          ]);
          notifier.assertNothingSent();
        });

        it('should link an active account, keep its password and email the owner', async () => {
          const active = UserMother.active();
          const before = active.toPrimitives();
          repository.setSearchResult(active);

          await resolver.resolve({ ...request, email: active.email.value });

          const [, to] = repository.lastUpdate();
          expect(to.password).toBe(before.password);
          expect(to.authMethods.map(({ provider: p }) => p)).toEqual([
            'local',
            provider
          ]);
          notifier.assertProviderLinkedSentTo(active.email, provider);
        });

        it('should write and send nothing when the same identity is already linked', async () => {
          const stored = UserMother.activeLinkedTo(provider, providerUserId);
          repository.setSearchResult(stored);

          await resolver.resolve({ ...request, email: stored.email.value });

          repository.assertNotWritten();
          notifier.assertNothingSent();
        });

        it('should refuse when the email belongs to an account linked to a different id of the provider', async () => {
          const stored = UserMother.activeLinkedTo(provider, 'another-id');
          repository.setSearchResult(stored);

          const result = resolver.resolve({
            ...request,
            email: stored.email.value
          });

          await expect(result).rejects.toThrow(DomainUnauthorizedException);
          await expect(result).rejects.toThrow(invalidAuthorizationMessage);
          repository.assertNotWritten();
        });

        it('should refuse an account found by email while it waits to be deleted, linking and creating nothing', async () => {
          const pending = UserMother.pendingDeletion(UserMother.active());
          repository.setSearchResult(pending);

          const result = resolver.resolve({
            ...request,
            email: pending.email.value
          });

          await expect(result).rejects.toThrow(DomainUnauthorizedException);
          await expect(result).rejects.toThrow(invalidAuthorizationMessage);
          repository.assertNotWritten();
          notifier.assertNothingSent();
        });

        it('should read the account again and link it once more after a stale write', async () => {
          const active = UserMother.active();
          repository.setSearchResults(
            active,
            UserMother.active({
              id: active.id,
              email: active.email,
              username: active.username
            })
          );
          repository.setUpdateOutcomes('stale', 'written');

          await resolver.resolve({ ...request, email: active.email.value });

          expect(repository.updateCount()).toBe(2);
          notifier.assertProviderLinkedSentTo(active.email, provider);
        });
      });
    }
  );
});
