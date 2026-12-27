import { CancelAccountPasswords } from '../../../../../src/Contexts/Auth/application/services/CancelAccountPasswords.js';
import type { User } from '../../../../../src/Contexts/Auth/domain/entities/User.js';
import type { UpdateUserOutcome } from '../../../../../src/Contexts/Auth/domain/repositories/interfaces/AuthRepository.js';
import { AuthRepositoryMock } from '../../__mocks__/AuthRepositoryMock.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');

describe('CancelAccountPasswords', () => {
  const buildHarness = (user: User | null) => {
    const repository = new AuthRepositoryMock();
    if (user !== null) repository.setStoredUser(user);

    return {
      repository,
      cancelAccountPasswords: new CancelAccountPasswords({
        authRepository: repository,
        clock: () => NOW
      })
    };
  };

  it('should remove the password of each account', async () => {
    const user = UserMother.activeLinkedTo('google');
    const { repository, cancelAccountPasswords } = buildHarness(user);

    await expect(cancelAccountPasswords.execute([user.id])).resolves.toEqual([
      { userId: user.id, result: 'changed' }
    ]);

    const [before, after] = repository.lastUpdate();
    expect(before).toEqual(user.toPrimitives());
    expect(after).not.toHaveProperty('password');
    expect(after.sessionGeneration).toEqual({ number: 1 });
    expect(after.metadata.updatedAt).toEqual(NOW);
  });

  it('should close the sessions of an account without a password', async () => {
    const user = UserMother.googleOnly();
    const { repository, cancelAccountPasswords } = buildHarness(user);

    await expect(cancelAccountPasswords.execute([user.id])).resolves.toEqual([
      { userId: user.id, result: 'changed' }
    ]);
    expect(repository.lastUpdate()[1].sessionGeneration).toEqual({ number: 1 });
  });

  it.each<[string, User | null, UpdateUserOutcome, string]>([
    ['does not exist', null, 'written', 'notFound'],
    ['changes meanwhile', UserMother.active(), 'stale', 'conflict']
  ])(
    'should say so when an account %s',
    async (_case, user, outcome, result) => {
      const { repository, cancelAccountPasswords } = buildHarness(user);
      repository.setUpdateOutcomes(outcome);

      await expect(cancelAccountPasswords.execute(['id'])).resolves.toEqual([
        { userId: 'id', result }
      ]);
    }
  );

  it('should count the accounts found', async () => {
    const { cancelAccountPasswords } = buildHarness(UserMother.active());

    await expect(cancelAccountPasswords.countFound(['id'])).resolves.toBe(1);
  });
});
