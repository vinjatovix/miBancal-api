import type { Mocked } from 'vitest';

import { RequestAccountDeletion } from '../../../../../src/Contexts/Auth/application/useCases/RequestAccountDeletion.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { AuthRepositoryMock } from '../../__mocks__/AuthRepositoryMock.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

const NOW = new Date('2026-12-10T10:00:00.000Z');
const EARLIER = new Date('2026-12-10T08:00:00.000Z');

const buildLogger = (): Mocked<AppLogger> => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

describe('RequestAccountDeletion', () => {
  let repository: AuthRepositoryMock;
  let logger: Mocked<AppLogger>;
  let requestAccountDeletion: RequestAccountDeletion;

  beforeEach(() => {
    repository = new AuthRepositoryMock();
    logger = buildLogger();
    requestAccountDeletion = new RequestAccountDeletion({
      authRepository: repository,
      clock: () => NOW,
      logger
    });
  });

  it('should record the request time on the account', async () => {
    const user = UserMother.active();
    const before = user.toPrimitives();
    repository.setSearchByIdResult(user);

    await requestAccountDeletion.execute({ userId: user.id });

    const [from, to] = repository.lastUpdate();
    expect(from).toEqual(before);
    expect(to.deletionRequestedAt).toEqual(NOW);
    repository.assertSearchByIdHasBeenCalledWith(user.id);
  });

  it('should close every session and name the account by id only in the log', async () => {
    const user = UserMother.active();
    repository.setSearchByIdResult(user);

    await requestAccountDeletion.execute({ userId: user.id });

    expect(repository.lastUpdate()[1].sessionGeneration).toEqual({ number: 1 });
    expect(logger.info.mock.calls).toEqual([
      ['Account deletion requested', { userId: user.id }],
      ['Sessions closed', { userId: user.id, cause: 'deletionRequest' }]
    ]);
  });

  it('should write nothing when the account already asked', async () => {
    const user = UserMother.pendingDeletion(UserMother.active(), EARLIER);
    repository.setSearchByIdResult(user);

    await requestAccountDeletion.execute({ userId: user.id });

    expect(repository.updateCount()).toBe(0);
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('should succeed without a second write when a concurrent request stored first', async () => {
    const user = UserMother.active();
    vi.spyOn(repository, 'searchById')
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(
        UserMother.pendingDeletion(UserMother.active(), EARLIER)
      );
    repository.setUpdateOutcomes('stale');

    await expect(
      requestAccountDeletion.execute({ userId: user.id })
    ).resolves.toBeUndefined();

    expect(repository.updateCount()).toBe(1);
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('should store the request after another change got ahead', async () => {
    const user = UserMother.active();
    repository.setStoredUser(user);
    repository.setUpdateOutcomes('stale', 'written');

    await requestAccountDeletion.execute({ userId: user.id });

    expect(repository.updateCount()).toBe(2);
    expect(repository.lastUpdate()[1].deletionRequestedAt).toEqual(NOW);
    expect(logger.info).toHaveBeenCalledTimes(2);
  });

  it('should answer a conflict instead of losing the request', async () => {
    const user = UserMother.active();
    repository.setStoredUser(user);
    repository.setUpdateOutcomes('stale', 'stale', 'stale');

    await expect(
      requestAccountDeletion.execute({ userId: user.id })
    ).rejects.toThrow(DomainConflictException);

    expect(logger.info).not.toHaveBeenCalled();
  });

  it('should do nothing when the account no longer exists', async () => {
    const user = UserMother.active();
    repository.setSearchByIdResult(null);

    await expect(
      requestAccountDeletion.execute({ userId: user.id })
    ).resolves.toBeUndefined();

    repository.assertNotWritten();
  });
});
