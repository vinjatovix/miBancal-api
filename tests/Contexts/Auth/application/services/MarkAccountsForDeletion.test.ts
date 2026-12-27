import { MarkAccountsForDeletion } from '../../../../../src/Contexts/Auth/application/services/MarkAccountsForDeletion.js';
import { AuthRepositoryMock } from '../../__mocks__/AuthRepositoryMock.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');
const EARLIER = new Date('2026-12-24T10:00:00.000Z');

describe('MarkAccountsForDeletion', () => {
  let repository: AuthRepositoryMock;
  let markAccountsForDeletion: MarkAccountsForDeletion;

  beforeEach(() => {
    repository = new AuthRepositoryMock();
    markAccountsForDeletion = new MarkAccountsForDeletion({
      authRepository: repository,
      clock: () => NOW
    });
  });

  it('should record the request on each account', async () => {
    const user = UserMother.active();
    repository.setStoredUser(user);

    await expect(markAccountsForDeletion.execute([user.id])).resolves.toEqual([
      { userId: user.id, result: 'changed' }
    ]);

    const [before, after] = repository.lastUpdate();
    expect(before).toEqual(user.toPrimitives());
    expect(after.deletionRequestedAt).toEqual(NOW);
    expect(after.sessionGeneration).toEqual({ number: 1 });
  });

  it('should write nothing on an account that is already marked', async () => {
    const user = UserMother.pendingDeletion(UserMother.active(), EARLIER);
    repository.setStoredUser(user);

    await expect(markAccountsForDeletion.execute([user.id])).resolves.toEqual([
      { userId: user.id, result: 'unchanged' }
    ]);
    repository.assertNotWritten();
  });

  it('should continue after an account that another change got ahead of', async () => {
    const user = UserMother.active();
    repository.setStoredUser(user);
    repository.setUpdateOutcomes('stale', 'written');

    const changes = await markAccountsForDeletion.execute(['first', 'second']);

    expect(changes).toEqual([
      { userId: 'first', result: 'conflict' },
      { userId: 'second', result: 'changed' }
    ]);
  });

  it('should name an account that does not exist', async () => {
    repository.setSearchByIdResult(null);

    await expect(markAccountsForDeletion.execute(['missing'])).resolves.toEqual(
      [{ userId: 'missing', result: 'notFound' }]
    );
    repository.assertNotWritten();
  });

  it('should count the accounts found without writing', async () => {
    repository.setSearchByIdResult(null);
    await expect(markAccountsForDeletion.countFound(['missing'])).resolves.toBe(
      0
    );

    repository.setSearchByIdResult(UserMother.active());
    await expect(
      markAccountsForDeletion.countFound(['first', 'second'])
    ).resolves.toBe(2);

    repository.assertNotWritten();
  });
});
