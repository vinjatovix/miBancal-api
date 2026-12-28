import {
  ensureOwner,
  ensureSameOwner
} from '../../../../../../src/Contexts/Agro/LocationSharing/application/services/accessGuards.js';
import { randomUserId } from '../../../../../../src/Contexts/Auth/domain/UserId.js';
import {
  DomainConflictException,
  DomainForbiddenException
} from '../../../../../../src/Contexts/shared/domain/errors/index.js';

const caught = (action: () => void): unknown => {
  try {
    action();
    return undefined;
  } catch (error) {
    return error;
  }
};

describe('access guards', () => {
  it('lets the owner through and forbids an editor', () => {
    const ownerId = randomUserId();

    expect(() => ensureOwner({ ownerId, permission: 'owner' })).not.toThrow();
    expect(() => ensureOwner({ ownerId, permission: 'editor' })).toThrow(
      DomainForbiddenException
    );
  });

  it('accepts records of one owner and gives back who it is', () => {
    const ownerId = randomUserId();

    expect(ensureSameOwner([{ ownerId }, { ownerId }])).toBe(ownerId);
  });

  it('refuses records of two owners naming only the cause', () => {
    const mixOwners = (): string =>
      ensureSameOwner([
        { ownerId: randomUserId() },
        { ownerId: randomUserId() }
      ]);

    expect(mixOwners).toThrow(DomainConflictException);
    expect(caught(mixOwners)).toMatchObject({
      errors: { conflictType: 'differentOwner' }
    });
  });
});
