import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';

export type DeleteSeedLotDependencies = {
  seedLotRepository: SeedLotRepository;
};

/** Soft delete only: crops sown from the lot keep pointing to it. */
export class DeleteSeedLot {
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ seedLotRepository }: DeleteSeedLotDependencies) {
    this.seedLotRepository = seedLotRepository;
  }

  async execute(
    id: string,
    userId: string,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const seedLot = ensureFound(
      await this.seedLotRepository.findOwnedActiveById(id, userId),
      'SeedLot',
      id
    );

    ensureVersion(seedLot.version, expectedVersions, 'SeedLot', id);

    const before = seedLot.toPrimitives();
    seedLot.markAsDeleted(user, new Date());

    await this.seedLotRepository.updateWithDiff(before, seedLot.toPrimitives());
  }
}
