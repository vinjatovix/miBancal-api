import type { SownSeed } from '../../domain/germination/index.js';
import type { SeedLotId } from '../../domain/SeedLotId.js';

export interface SownSeedReader {
  /**
   * The crops `userId` sowed from the lot, in one read. Bought seedlings and
   * crops removed as placed by mistake were never sown from it and are left out.
   */
  findSownFromLot(seedLotId: SeedLotId, userId: string): Promise<SownSeed[]>;
}
