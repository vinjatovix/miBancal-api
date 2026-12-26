import { changeAccountWithRetry } from '../../../../../src/Contexts/Auth/application/services/index.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { AuthRepositoryMock } from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

const AT = new Date('2026-12-25T10:00:00.000Z');

const closeSessions = (user: User): void => user.closeSessions(AT);

describe('changeAccountWithRetry', () => {
  let repository: AuthRepositoryMock;

  beforeEach(() => {
    repository = new AuthRepositoryMock();
  });

  it('should write the change from the state that it read', async () => {
    const user = UserMother.active();
    const before = user.toPrimitives();

    await expect(
      changeAccountWithRetry({
        authRepository: repository,
        find: () => Promise.resolve(user),
        change: closeSessions
      })
    ).resolves.toBe(user);

    expect(repository.lastUpdate()).toEqual([before, user.toPrimitives()]);
  });

  it('should read the account again after a concurrent change', async () => {
    const first = UserMother.active();
    const second = UserMother.withSessionGeneration({ number: 1 }, first);
    const secondBefore = second.toPrimitives();
    const find = jest
      .fn<Promise<User>, []>()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    repository.setUpdateOutcomes('stale', 'written');

    await expect(
      changeAccountWithRetry({
        authRepository: repository,
        find,
        change: closeSessions
      })
    ).resolves.toBe(second);

    const [before, after] = repository.lastUpdate();
    expect(before).toEqual(secondBefore);
    expect(after.sessionGeneration).toEqual({ number: 2 });
  });

  it('should end when the account found after a concurrent change is gone', async () => {
    const find = jest
      .fn<Promise<User | null>, []>()
      .mockResolvedValueOnce(UserMother.active())
      .mockResolvedValueOnce(null);
    repository.setUpdateOutcomes('stale');

    await expect(
      changeAccountWithRetry({
        authRepository: repository,
        find,
        change: closeSessions
      })
    ).resolves.toBeNull();

    expect(repository.updateCount()).toBe(1);
  });

  it('should answer a conflict after three concurrent changes', async () => {
    repository.setUpdateOutcomes('stale', 'stale', 'stale');

    await expect(
      changeAccountWithRetry({
        authRepository: repository,
        find: () => Promise.resolve(UserMother.active()),
        change: closeSessions
      })
    ).rejects.toThrow(DomainConflictException);

    expect(repository.updateCount()).toBe(3);
  });
});
