import type { Response } from 'express';

import type { Bed } from '../../../../Contexts/Agro/Beds/domain/entities/Bed.js';
import type { BedShape } from '../../../../Contexts/Agro/Beds/domain/valueObjects/BedShape.js';
import type { LocationForReader } from '../../../../Contexts/Agro/Locations/application/useCases/types/LocationForReader.js';
import type { LocationPrimitives } from '../../../../Contexts/Agro/Locations/domain/entities/types/LocationPrimitives.js';
import { locationDomainMapper } from '../../../../Contexts/Agro/Locations/mappers/locationDomainMapper.js';
import type { LocationPermission } from '../../../../Contexts/Agro/LocationSharing/domain/entities/LocationAccess.js';

export type LocationBedSummaryResponse = {
  id: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  shape: BedShape;
  position?: { x: number; y: number } | null;
  rotation?: number;
  netOrientation?: number;
};

export type LocationResponse = {
  id: string;
  name: string;
  latitude?: number;
  longitude?: number;
  northAngle?: number;
  createdAt: Date;
  createdBy: string;
  updatedAt: Date;
  updatedBy: string;
  beds?: LocationBedSummaryResponse[];
  version: number;
  permission: LocationPermission;
  ownerUsername?: string;
};

const toBedSummary = (bed: Bed): LocationBedSummaryResponse => ({
  id: bed.id,
  name: bed.name.value,
  width: bed.width.value,
  height: bed.height.value,
  depth: bed.depth.value,
  shape: bed.shape,
  position: bed.position ?? null,
  rotation: bed.rotation ?? 0,
  ...(bed.netOrientation !== undefined && {
    netOrientation: bed.netOrientation
  })
});

const fromPrimitives = (
  primitives: LocationPrimitives,
  beds?: readonly Bed[]
): Omit<LocationResponse, 'permission' | 'ownerUsername'> => ({
  id: primitives.id,
  name: primitives.name,
  ...(primitives.latitude !== undefined && { latitude: primitives.latitude }),
  ...(primitives.longitude !== undefined && {
    longitude: primitives.longitude
  }),
  ...(primitives.northAngle !== undefined && {
    northAngle: primitives.northAngle
  }),
  createdAt: primitives.metadata.createdAt,
  createdBy: primitives.metadata.createdBy,
  updatedAt: primitives.metadata.updatedAt,
  updatedBy: primitives.metadata.updatedBy,
  ...(beds !== undefined && { beds: beds.map(toBedSummary) }),
  version: primitives.version
});

/** Never leaks `status` or `deletedAt`. */
export const toLocationResponse = (
  { location, permission, ownerUsername }: LocationForReader,
  beds?: readonly Bed[]
): LocationResponse => ({
  ...fromPrimitives(locationDomainMapper.toPrimitives(location), beds),
  permission,
  ...(ownerUsername !== undefined && { ownerUsername })
});

/**
 * The body depends on who reads and the ETag names only the stored version, so
 * two people who share a browser must never reuse each other's copy.
 */
export const varyByReader = (res: Response): void => {
  res.vary('Authorization');
};
