import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import { ensureOwner } from '../../../LocationSharing/application/services/accessGuards.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';

export type DeleteSeedLotDependencies = {
  gardenAccess: GardenAccess;
  seedLotRepository: SeedLotRepository;
};

/** Soft delete only: crops sown from the lot keep pointing to it. */
export class DeleteSeedLot {
  private readonly gardenAccess: GardenAccess;
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ gardenAccess, seedLotRepository }: DeleteSeedLotDependencies) {
    this.gardenAccess = gardenAccess;
    this.seedLotRepository = seedLotRepository;
  }

  async execute(
    id: string,
    userId: string,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const opened = await this.gardenAccess.openSeedLot(id, userId);
    ensureOwner(opened);
    const { record: seedLot } = opened;

    ensureVersion(seedLot.version, expectedVersions, 'SeedLot', id);

    const before = seedLot.toPrimitives();
    seedLot.markAsDeleted(user, new Date());

    await this.seedLotRepository.updateWithDiff(before, seedLot.toPrimitives());
  }
}
