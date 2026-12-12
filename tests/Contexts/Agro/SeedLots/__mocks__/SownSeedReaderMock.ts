import type { SownSeedReader } from '../../../../../src/Contexts/Agro/SeedLots/application/queries/index.js';
import type { SownSeed } from '../../../../../src/Contexts/Agro/SeedLots/domain/germination/index.js';
import type { SeedLotId } from '../../../../../src/Contexts/Agro/SeedLots/domain/SeedLotId.js';

export class SownSeedReaderMock implements SownSeedReader {
  readonly calls: Array<{ seedLotId: SeedLotId; userId: string }> = [];
  private seeds: SownSeed[] = [];

  findSownFromLot(seedLotId: SeedLotId, userId: string): Promise<SownSeed[]> {
    this.calls.push({ seedLotId, userId });

    return Promise.resolve(this.seeds);
  }

  given(...seeds: SownSeed[]): void {
    this.seeds = seeds;
  }
}
