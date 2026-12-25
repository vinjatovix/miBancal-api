import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import { ensureOwner } from '../../../LocationSharing/application/services/accessGuards.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';
import { seedLotInputMapper } from '../../mappers/seedLotInputMapper.js';
import type { UpdateSeedLotInput } from './interfaces/UpdateSeedLotInput.js';

export type UpdateSeedLotDependencies = {
  gardenAccess: GardenAccess;
  seedLotRepository: SeedLotRepository;
};

export class UpdateSeedLot {
  private readonly gardenAccess: GardenAccess;
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ gardenAccess, seedLotRepository }: UpdateSeedLotDependencies) {
    this.gardenAccess = gardenAccess;
    this.seedLotRepository = seedLotRepository;
  }

  async execute(
    input: UpdateSeedLotInput,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<SeedLot> {
    const opened = await this.gardenAccess.openSeedLot(input.id, input.userId);
    ensureOwner(opened);
    const { record: seedLot } = opened;

    ensureVersion(seedLot.version, expectedVersions, 'SeedLot', input.id);

    const before = seedLot.toPrimitives();
    seedLot.updateDetails(
      seedLotInputMapper.toChanges(input),
      user,
      new Date()
    );

    seedLot.syncVersion(
      await this.seedLotRepository.updateWithDiff(
        before,
        seedLot.toPrimitives()
      )
    );

    return seedLot;
  }
}
