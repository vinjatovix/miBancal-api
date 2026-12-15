import { createUserId } from '../../../Auth/domain/UserId.js';
import {
  Metadata,
  PositiveNumber
} from '../../../shared/domain/valueObject/index.js';
import { createBedId } from '../domain/BedId.js';
import { BedName } from '../domain/BedName.js';
import { Bed } from '../domain/entities/Bed.js';
import type { BedPrimitives } from '../domain/entities/types/BedPrimitives.js';
import { pickBedClassification } from '../domain/valueObjects/BedClassification.js';
import type { BedDomainMapper } from './interfaces/BedDomainMapper.js';

export const bedDomainMapper: BedDomainMapper = {
  toPrimitives(bed: Bed): BedPrimitives {
    return {
      id: bed.id,
      userId: bed.userId,
      locationId: bed.locationId,
      name: bed.name.value,
      width: bed.width.value,
      height: bed.height.value,
      depth: bed.depth.value,
      shape: bed.shape,
      ...(bed.latitude !== undefined && { latitude: bed.latitude }),
      ...(bed.longitude !== undefined && { longitude: bed.longitude }),
      ...(bed.position !== undefined && { position: bed.position }),
      ...(bed.rotation !== undefined && { rotation: bed.rotation }),
      ...(bed.netOrientation !== undefined && {
        netOrientation: bed.netOrientation
      }),
      ...pickBedClassification(bed),
      metadata: bed.metadata.toPrimitives(),
      deleted: bed.isDeleted,
      ...(bed.deletedAt && { deletedAt: bed.deletedAt.toISOString() }),
      version: bed.version
    };
  },

  fromPrimitives(primitives: BedPrimitives): Bed {
    return Bed.create({
      id: createBedId(primitives.id),
      userId: createUserId(primitives.userId),
      locationId: primitives.locationId ?? null,
      name: new BedName(primitives.name),
      width: PositiveNumber.create(primitives.width),
      height: PositiveNumber.create(primitives.height),
      depth: PositiveNumber.create(primitives.depth),
      shape: primitives.shape,
      ...(primitives.latitude !== undefined && {
        latitude: primitives.latitude
      }),
      ...(primitives.longitude !== undefined && {
        longitude: primitives.longitude
      }),
      ...(primitives.position !== undefined && {
        position: primitives.position ?? undefined
      }),
      ...(primitives.rotation !== undefined && {
        rotation: primitives.rotation
      }),
      ...(primitives.netOrientation !== undefined && {
        netOrientation: primitives.netOrientation
      }),
      ...pickBedClassification(primitives),
      deleted: primitives.deleted,
      ...(primitives.deletedAt && {
        deletedAt: new Date(primitives.deletedAt)
      }),
      metadata: Metadata.fromPrimitives(primitives.metadata),
      version: primitives.version
    });
  }
};
