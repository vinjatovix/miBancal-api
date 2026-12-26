import { SignOutAll } from '../../../../../src/Contexts/Auth/application/index.js';
import { InvalidSessionException } from '../../../../../src/Contexts/Auth/domain/errors/index.js';
import { randomUserSessionId } from '../../../../../src/Contexts/Auth/domain/UserSessionId.js';
import { DomainConflictException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import { AuthRepositoryMock } from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';
import { recordedLogger } from '../__fixtures__/recordedLogger.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');

describe('SignOutAll', () => {
  let repository: AuthRepositoryMock;
  let signOutAll: SignOutAll;

  beforeEach(() => {
    recordedLogger.info.mockClear();
    repository = new AuthRepositoryMock();
    signOutAll = new SignOutAll({
      authRepository: repository,
      sessionClock: () => NOW,
      logger: recordedLogger
    });
  });

  it('should close every session, also after another change got ahead', async () => {
    const user = UserMother.withSessionGeneration({
      number: 1,
      exemptSessionId: randomUserSessionId()
    });
    repository.setStoredUser(user);
    repository.setUpdateOutcomes('stale', 'written');

    await signOutAll.execute({ userId: user.id });

    expect(repository.updateCount()).toBe(2);
    const [, closed] = repository.lastUpdate();
    expect(closed.sessionGeneration).toEqual({ number: 2 });
    expect(closed.metadata.updatedAt).toEqual(NOW);
    expect(recordedLogger.info.mock.calls).toEqual([
      ['Sessions closed', { userId: user.id, cause: 'signOutAll' }]
    ]);
  });

  it('should answer a conflict and log nothing when other changes keep getting ahead', async () => {
    const user = UserMother.active();
    repository.setStoredUser(user);
    repository.setUpdateOutcomes('stale', 'stale', 'stale');

    await expect(signOutAll.execute({ userId: user.id })).rejects.toThrow(
      DomainConflictException
    );

    expect(repository.updateCount()).toBe(3);
    expect(recordedLogger.info).not.toHaveBeenCalled();
  });

  it('should refuse like a bad token when the account is gone', async () => {
    await expect(
      signOutAll.execute({ userId: UserMother.active().id })
    ).rejects.toThrow(InvalidSessionException);
  });
});
