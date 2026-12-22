import { DomainConflictException } from '../../../../shared/domain/errors/index.js';

export const canvasConflicts = {
  bedOverlap: (errors: {
    bedId: string;
    otherBedId?: string;
    copyIndex?: string;
  }): DomainConflictException =>
    new DomainConflictException('Bed placement collides with another bed', {
      conflictType: 'bedOverlap',
      ...errors
    }),

  greenhouseOverlap: (errors: {
    greenhouseId: string;
    otherGreenhouseId?: string;
  }): DomainConflictException =>
    new DomainConflictException('Greenhouses cannot overlap', {
      conflictType: 'greenhouseOverlap',
      ...errors
    }),

  structureBoundary: (errors: {
    bedId: string;
    greenhouseId: string;
    copyIndex?: string;
  }): DomainConflictException =>
    new DomainConflictException('A bed cannot cross a greenhouse wall', {
      conflictType: 'structureBoundary',
      ...errors
    }),

  greenhouseEnvironment: (greenhouseId: string): DomainConflictException =>
    new DomainConflictException('A bed inside a greenhouse is a greenhouse', {
      conflictType: 'greenhouseEnvironment',
      greenhouseId
    }),

  immovableBedType: (errors: {
    bedId: string;
    bedType?: string;
  }): DomainConflictException =>
    new DomainConflictException(
      'Only mobile beds (containers and seedbeds) can be relocated to another location',
      {
        conflictType: 'immovableBedType',
        bedId: errors.bedId,
        ...(errors.bedType !== undefined ? { bedType: errors.bedType } : {})
      }
    )
};

/** `undefined` leaves the environment alone; `null` would clear it. */
export const assertEnvironmentInside = (
  requested: string | null | undefined,
  greenhouseId: string
): void => {
  if (requested !== undefined && requested !== 'greenhouse') {
    throw canvasConflicts.greenhouseEnvironment(greenhouseId);
  }
};
