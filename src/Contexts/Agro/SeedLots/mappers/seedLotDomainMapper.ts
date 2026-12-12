import { SeedLot } from '../domain/entities/SeedLot.js';
import type { SeedLotPrimitives } from '../domain/entities/types/SeedLotPrimitives.js';
import type { SeedLotDomainMapper } from './interfaces/SeedLotDomainMapper.js';

export const seedLotDomainMapper: SeedLotDomainMapper = {
  toPrimitives(seedLot: SeedLot): SeedLotPrimitives {
    return seedLot.toPrimitives();
  },

  fromPrimitives(primitives: SeedLotPrimitives): SeedLot {
    return SeedLot.fromPrimitives(primitives);
  }
};
