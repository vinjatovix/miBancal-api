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

export const ensureSameOwner = (
  opened: readonly Pick<GardenPermission, 'ownerId'>[]
): void => {
  if (new Set(opened.map(({ ownerId }) => ownerId)).size > 1) {
    throw new DomainConflictException(
      'Beds and crops cannot change hands between owners',
      { conflictType: 'differentOwner' }
    );
  }
};
