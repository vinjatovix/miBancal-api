import { ChangeUserRoles } from '../../../../../src/Contexts/Auth/application/useCases/ChangeUserRoles.js';
import { UserRoles } from '../../../../../src/Contexts/Auth/domain/value-objects/UserRoles.js';
import {
  DomainConflictException,
  DomainNotFoundException,
  DomainStaleVersionException
} from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  buildRecordingLogger,
  type RecordingLogger
} from '../../../../apps/agroApi/middlewares/fixtures/requestLoggerFakes.js';
import { UnitOfWorkMock } from '../../../shared/__mocks__/UnitOfWorkMock.js';
import { AuthRepositoryMock } from '../../__mocks__/index.js';
import { UserMother } from '../../domain/mothers/UserMother.js';

describe('ChangeUserRoles', () => {
  const actor = { id: 'acting-admin-id', username: 'acting-admin' };

  let repository: AuthRepositoryMock;
  let unitOfWork: UnitOfWorkMock;
  let logger: RecordingLogger;
  let useCase: ChangeUserRoles;

  const seedTarget = (roles: string[]) => {
    const target = UserMother.create({
      roles: new UserRoles(roles),
      emailValidated: true
    });
    repository.setSearchByIdResult(target);
    return target;
  };

  beforeEach(() => {
    repository = new AuthRepositoryMock();
    unitOfWork = new UnitOfWorkMock();
    logger = buildRecordingLogger();
    useCase = new ChangeUserRoles({
      authRepository: repository,
      logger,
      unitOfWork
    });
  });

  describe('grant', () => {
    it('resolves the target, mutates, persists and returns the resulting primitives', async () => {
      const target = seedTarget(['user']);
      repository.setUpdateRolesOutcome('written');

      const result = await useCase.execute(
        { userId: target.id, add: ['admin'], remove: [] },
        actor,
        [target.version]
      );

      repository.assertSearchByIdHasBeenCalledWith(target.id);
      expect(repository.updateRolesCount()).toBe(1);
      expect(result.roles).toEqual(expect.arrayContaining(['user', 'admin']));
      // Target started at version 0; a written role change advances it to 1.
      expect(result.version).toBe(1);
      expect(result.metadata.updatedBy).toBe(actor.username);
    });

    it('runs inside the unit of work and reserves no guard for a pure grant', async () => {
      const target = seedTarget(['user']);
      repository.setUpdateRolesOutcome('written');

      await useCase.execute(
        { userId: target.id, add: ['admin'], remove: [] },
        actor,
        [target.version]
      );

      expect(unitOfWork.runCount).toBe(1);
      repository.assertGuardNotReserved();
    });
  });

  describe('preconditions', () => {
    it('refuses a missing target with 404', async () => {
      repository.setSearchByIdResult(null);

      await expect(
        useCase.execute(
          { userId: 'missing', add: ['admin'], remove: [] },
          actor,
          [0]
        )
      ).rejects.toBeInstanceOf(DomainNotFoundException);
      repository.assertRolesNotUpdated();
    });

    it('refuses a stale version with 412', async () => {
      const target = seedTarget(['user']);

      await expect(
        useCase.execute(
          { userId: target.id, add: ['admin'], remove: [] },
          actor,
          [target.version + 99]
        )
      ).rejects.toBeInstanceOf(DomainStaleVersionException);
      repository.assertRolesNotUpdated();
    });
  });

  describe('last administrator', () => {
    it('refuses removing admin when only one administrator remains (409)', async () => {
      const target = seedTarget(['user', 'admin']);
      repository.setCountByRole(1);

      await expect(
        useCase.execute(
          { userId: target.id, add: [], remove: ['admin'] },
          actor,
          [target.version]
        )
      ).rejects.toBeInstanceOf(DomainConflictException);
      repository.assertRolesNotUpdated();
    });

    it('proceeds when more than one administrator remains', async () => {
      const target = seedTarget(['user', 'admin']);
      repository.setCountByRole(2);
      repository.setUpdateRolesOutcome('written');

      const result = await useCase.execute(
        { userId: target.id, add: [], remove: ['admin'] },
        actor,
        [target.version]
      );

      expect(result.roles).toEqual(['user']);
      expect(repository.updateRolesCount()).toBe(1);
      repository.assertGuardReservedWith('admin');
      repository.assertGuardReservedBeforeCount();
    });
  });

  describe('log entry', () => {
    const entryFor = (
      targetUserId: string,
      rolesAdded: string[],
      rolesRemoved: string[],
      actorUserId: string = actor.id
    ): [string, Record<string, unknown>] => [
      'User roles changed',
      { actorUserId, targetUserId, rolesAdded, rolesRemoved }
    ];

    it('names both accounts and the roles added and removed', async () => {
      const target = seedTarget(['user', 'collaborator']);

      await useCase.execute(
        {
          userId: target.id,
          add: ['admin'],
          remove: ['collaborator']
        },
        actor,
        [target.version]
      );

      expect(logger.info.mock.calls).toStrictEqual([
        entryFor(target.id, ['admin'], ['collaborator'])
      ]);
    });

    it('leaves out a requested grant that the account already held', async () => {
      const target = seedTarget(['user', 'collaborator']);

      await useCase.execute(
        { userId: target.id, add: ['admin', 'collaborator'], remove: [] },
        actor,
        [target.version]
      );

      expect(logger.info.mock.calls).toStrictEqual([
        entryFor(target.id, ['admin'], [])
      ]);
    });

    it('leaves out a requested removal that the account did not hold', async () => {
      const target = seedTarget(['user', 'admin']);

      await useCase.execute(
        { userId: target.id, add: [], remove: ['admin', 'collaborator'] },
        actor,
        [target.version]
      );

      expect(logger.info.mock.calls).toStrictEqual([
        entryFor(target.id, [], ['admin'])
      ]);
    });

    it('names the same account twice when an administrator changes their own roles', async () => {
      const target = seedTarget(['user', 'admin']);

      await useCase.execute(
        { userId: target.id, add: ['collaborator'], remove: [] },
        { id: target.id, username: target.username.value },
        [target.version]
      );

      expect(logger.info.mock.calls).toStrictEqual([
        entryFor(target.id, ['collaborator'], [], target.id)
      ]);
    });

    it('is written after the unit of work ends', async () => {
      const target = seedTarget(['user']);
      const insideUnit: boolean[] = [];
      logger.info.mockImplementation(() => {
        insideUnit.push(unitOfWork.isInsideUnit());
      });

      await useCase.execute(
        { userId: target.id, add: ['admin'], remove: [] },
        actor,
        [target.version]
      );

      expect(insideUnit).toEqual([false]);
    });

    it('is written once when the transaction is retried', async () => {
      const target = UserMother.create({
        roles: new UserRoles(['user']),
        emailValidated: true
      });
      repository.setStoredUser(target);
      unitOfWork.retryWorkOnce();

      await useCase.execute(
        { userId: target.id, add: ['admin'], remove: [] },
        actor,
        [target.version]
      );

      expect(repository.updateRolesCount()).toBe(2);
      expect(logger.info.mock.calls).toStrictEqual([
        entryFor(target.id, ['admin'], [])
      ]);
    });

    it('is not written when no role changes', async () => {
      const target = seedTarget(['user', 'admin']);
      repository.setUpdateRolesOutcome('unchanged');

      await useCase.execute(
        { userId: target.id, add: ['admin'], remove: [] },
        actor,
        [target.version]
      );

      expect(logger.info).not.toHaveBeenCalled();
    });

    it('is not written when the account does not exist', async () => {
      repository.setSearchByIdResult(null);

      await expect(
        useCase.execute(
          { userId: 'missing', add: ['admin'], remove: [] },
          actor,
          [0]
        )
      ).rejects.toBeInstanceOf(DomainNotFoundException);

      expect(logger.info).not.toHaveBeenCalled();
    });

    it('is not written when the version is stale', async () => {
      const target = seedTarget(['user']);

      await expect(
        useCase.execute(
          { userId: target.id, add: ['admin'], remove: [] },
          actor,
          [target.version + 1]
        )
      ).rejects.toBeInstanceOf(DomainStaleVersionException);

      expect(logger.info).not.toHaveBeenCalled();
    });

    it('is not written when the last administrator is kept', async () => {
      const target = seedTarget(['user', 'admin']);
      repository.setCountByRole(1);

      await expect(
        useCase.execute(
          { userId: target.id, add: [], remove: ['admin'] },
          actor,
          [target.version]
        )
      ).rejects.toBeInstanceOf(DomainConflictException);

      expect(logger.info).not.toHaveBeenCalled();
    });

    it('is not written when the commit fails', async () => {
      const target = seedTarget(['user']);
      const commitError = new TypeError('commit failed');
      unitOfWork.failCommitWith(commitError);

      await expect(
        useCase.execute(
          { userId: target.id, add: ['admin'], remove: [] },
          actor,
          [target.version]
        )
      ).rejects.toBe(commitError);

      expect(repository.updateRolesCount()).toBe(1);
      expect(logger.info).not.toHaveBeenCalled();
    });
  });
});
