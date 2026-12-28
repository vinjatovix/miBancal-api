import {
  DomainConflictException,
  DomainForbiddenException
} from '../../../../shared/domain/errors/index.js';
import type { GardenPermission } from './GardenAccess.js';

export const ensureOwner = ({ permission }: GardenPermission): void => {
  if (permission !== 'owner') {
    throw new DomainForbiddenException('Only the owner can do this');
  }
};

export const ensureOthersPlace = (
  destinations: readonly Pick<GardenPermission, 'ownerId'>[],
  giverId: string
): void => {
  if (destinations.some(({ ownerId }) => ownerId === giverId)) {
    throw new DomainConflictException(
      'A handover goes to a garden of another person',
      { conflictType: 'sameOwner' }
    );
  }
};

export const ensureSameOwner = (
  opened: readonly Pick<GardenPermission, 'ownerId'>[]
): string => {
  const [ownerId, ...others] = new Set(opened.map((item) => item.ownerId));
  if (ownerId === undefined || others.length > 0) {
    throw new DomainConflictException(
      'Beds and crops cannot change hands between owners',
      { conflictType: 'differentOwner' }
    );
  }
  return ownerId;
};
