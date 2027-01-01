import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { SeedLotId } from '../../../SeedLots/domain/SeedLotId.js';

export type LiveSeedLot = {
  readonly id: SeedLotId;
  readonly plantId: PlantId;
};

export interface SeedLotLookup {
  /**
   * The live lots of `userId` among `ids`, with their plant, in one read.
   * Deleted lots, other users' lots and unknown ids are simply missing.
   */
  findLiveOwnedByIds(
    ids: readonly SeedLotId[],
    userId: string
  ): Promise<LiveSeedLot[]>;
  /**
   * The variety that each of those lots of `ownerId` has, deleted lots
   * included. A lot without one is missing, as an unknown one is.
   */
  findVarietiesOwnedByIds(
    ids: readonly SeedLotId[],
    ownerId: string
  ): Promise<ReadonlyMap<SeedLotId, string>>;
}
