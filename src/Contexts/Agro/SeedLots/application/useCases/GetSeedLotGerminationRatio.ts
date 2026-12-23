import { ensureOwner } from '../../../LocationSharing/application/services/accessGuards.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import {
  type GerminationRatio,
  germinationRatioOf
} from '../../domain/germination/index.js';
import type { SownSeedReader } from '../queries/index.js';

export type SeedLotGerminationRatio = GerminationRatio & {
  readonly seedLotId: string;
};

export type GetSeedLotGerminationRatioInput = {
  readonly id: string;
  readonly withHoles: boolean;
};

export type GetSeedLotGerminationRatioDependencies = {
  gardenAccess: GardenAccess;
  sownSeedReader: SownSeedReader;
};

export class GetSeedLotGerminationRatio {
  private readonly gardenAccess: GardenAccess;
  private readonly sownSeedReader: SownSeedReader;

  constructor({
    gardenAccess,
    sownSeedReader
  }: GetSeedLotGerminationRatioDependencies) {
    this.gardenAccess = gardenAccess;
    this.sownSeedReader = sownSeedReader;
  }

  async execute(
    { id, withHoles }: GetSeedLotGerminationRatioInput,
    userId: string
  ): Promise<SeedLotGerminationRatio> {
    const opened = await this.gardenAccess.openSeedLot(id, userId);
    ensureOwner(opened);
    const { record: seedLot } = opened;
    const seeds = await this.sownSeedReader.findSownFromLot(seedLot.id, userId);

    return {
      seedLotId: seedLot.id,
      ...germinationRatioOf(seeds, { withHoles })
    };
  }
}
