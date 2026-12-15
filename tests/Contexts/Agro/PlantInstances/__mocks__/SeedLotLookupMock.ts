import type {
  LiveSeedLot,
  SeedLotLookup
} from '../../../../../src/Contexts/Agro/PlantInstances/application/queries/index.js';
import type { SeedLotId } from '../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';

type OwnedLot = LiveSeedLot & { readonly userId: string };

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
        .filter((lot) => lot.userId === userId && ids.includes(lot.id))
        .map(({ id, plantId }) => ({ id, plantId }))
    );
  }

  given(...lots: OwnedLot[]): void {
    this.lots.push(...lots);
  }
}
