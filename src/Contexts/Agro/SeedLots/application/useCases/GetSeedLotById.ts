import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';

export type GetSeedLotByIdDependencies = {
  seedLotRepository: SeedLotRepository;
};

export class GetSeedLotById {
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ seedLotRepository }: GetSeedLotByIdDependencies) {
    this.seedLotRepository = seedLotRepository;
  }

  async execute(id: string, userId: string): Promise<SeedLot> {
    return ensureFound(
      await this.seedLotRepository.findOwnedActiveById(id, userId),
      'SeedLot',
      id
    );
  }
}
