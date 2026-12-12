import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotPrimitives } from '../../domain/entities/types/SeedLotPrimitives.js';

export interface SeedLotDomainMapper {
  toPrimitives(seedLot: SeedLot): SeedLotPrimitives;
  fromPrimitives(primitives: SeedLotPrimitives): SeedLot;
}
