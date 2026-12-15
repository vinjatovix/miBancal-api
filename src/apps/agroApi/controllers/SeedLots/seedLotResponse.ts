import type { SeedLot } from '../../../../Contexts/Agro/SeedLots/domain/entities/SeedLot.js';
import type { SeedLotResponse } from './responseSchemas.js';

/** Never leaks the owner, `status` or `deletedAt`. */
export const toSeedLotResponse = (seedLot: SeedLot): SeedLotResponse => {
  const {
    userId: _userId,
    status: _status,
    deletedAt: _deletedAt,
    metadata,
    ...fields
  } = seedLot.toPrimitives();

  return {
    ...fields,
    createdAt: metadata.createdAt,
    updatedAt: metadata.updatedAt
  };
};
