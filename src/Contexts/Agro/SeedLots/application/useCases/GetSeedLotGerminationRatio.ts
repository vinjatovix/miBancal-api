import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import {
  type GerminationRatio,
  germinationRatioOf
} from '../../domain/germination/index.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';
import type { SownSeedReader } from '../queries/index.js';

export type SeedLotGerminationRatio = GerminationRatio & {
  readonly seedLotId: string;
};

export type GetSeedLotGerminationRatioInput = {
  readonly id: string;
  readonly withHoles: boolean;
};

export type GetSeedLotGerminationRatioDependencies = {
  seedLotRepository: SeedLotRepository;
  sownSeedReader: SownSeedReader;
};

export class GetSeedLotGerminationRatio {
  private readonly seedLotRepository: SeedLotRepository;
  private readonly sownSeedReader: SownSeedReader;

  constructor({
    seedLotRepository,
    sownSeedReader
  }: GetSeedLotGerminationRatioDependencies) {
    this.seedLotRepository = seedLotRepository;
    this.sownSeedReader = sownSeedReader;
  }

  async execute(
    { id, withHoles }: GetSeedLotGerminationRatioInput,
    userId: string
  ): Promise<SeedLotGerminationRatio> {
    const seedLot = ensureFound(
      await this.seedLotRepository.findOwnedActiveById(id, userId),
      'SeedLot',
      id
    );
    const seeds = await this.sownSeedReader.findSownFromLot(seedLot.id, userId);

    return {
      seedLotId: seedLot.id,
      ...germinationRatioOf(seeds, { withHoles })
    };
  }
}
