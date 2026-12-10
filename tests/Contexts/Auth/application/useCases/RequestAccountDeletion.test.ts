import { RequestAccountDeletion } from '../../../../../src/Contexts/Auth/application/useCases/RequestAccountDeletion.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import { AuthRepositoryMock } from '../../__mocks__/AuthRepositoryMock.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

const NOW = new Date('2026-12-10T10:00:00.000Z');
const EARLIER = new Date('2026-12-10T08:00:00.000Z');

const buildLogger = (): jest.Mocked<AppLogger> => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
});

describe('RequestAccountDeletion', () => {
  let repository: AuthRepositoryMock;
  let logger: jest.Mocked<AppLogger>;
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

  it('should log the request naming the account by id only', async () => {
    const user = UserMother.active();
    repository.setSearchByIdResult(user);

    await requestAccountDeletion.execute({ userId: user.id });

    expect(logger.info).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(logger.info.mock.calls);
    expect(logged).toContain(user.id);
    expect(logged).not.toContain(user.email.value);
    expect(logged).not.toContain(user.username.value);
  });

  it('should write nothing when the account already asked', async () => {
    const user = UserMother.pendingDeletion(UserMother.active(), EARLIER);
    repository.setSearchByIdResult(user);

    await requestAccountDeletion.execute({ userId: user.id });

    expect(repository.updateCount()).toBe(0);
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('should treat a concurrent request that stored first as already asked', async () => {
    const user = UserMother.active();
    repository.setSearchByIdResult(user);
    repository.setUpdateOutcomes('stale');

    await expect(
      requestAccountDeletion.execute({ userId: user.id })
    ).resolves.toBeUndefined();

    expect(repository.updateCount()).toBe(1);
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
