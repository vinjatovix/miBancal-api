import type {
  LiveSeedLot,
  SeedLotLookup
} from '../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';
import type { SeedLotId } from '../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';

type OwnedLot = LiveSeedLot & {
  readonly userId: string;
  readonly variety?: string;
  readonly isDeleted?: boolean;
};

export class SeedLotLookupMock implements SeedLotLookup {
  readonly calls: Array<{ ids: readonly SeedLotId[]; userId: string }> = [];
  private readonly lots: OwnedLot[] = [];

  findLiveOwnedByIds(
    ids: readonly SeedLotId[],
    userId: string
  ): Promise<LiveSeedLot[]> {
    this.calls.push({ ids, userId });

    return Promise.resolve(
      this.lots
        .filter(
          (lot) =>
            lot.isDeleted !== true &&
            lot.userId === userId &&
            ids.includes(lot.id)
        )
        .map(({ id, plantId }) => ({ id, plantId }))
    );
  }

  findVarietiesOwnedByIds(
    ids: readonly SeedLotId[],
    ownerId: string
  ): Promise<ReadonlyMap<SeedLotId, string>> {
    return Promise.resolve(
      new Map(
        this.lots.flatMap(({ id, userId, variety }) =>
          variety !== undefined && userId === ownerId && ids.includes(id)
            ? [[id, variety] as const]
            : []
        )
      )
    );
  }

  given(...lots: OwnedLot[]): void {
    this.lots.push(...lots);
  }
}
