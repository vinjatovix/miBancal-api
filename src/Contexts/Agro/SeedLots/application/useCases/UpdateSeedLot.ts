import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';
import { seedLotInputMapper } from '../../mappers/seedLotInputMapper.js';
import type { UpdateSeedLotInput } from './interfaces/UpdateSeedLotInput.js';

export type UpdateSeedLotDependencies = {
  seedLotRepository: SeedLotRepository;
};

export class UpdateSeedLot {
  private readonly seedLotRepository: SeedLotRepository;

  constructor({ seedLotRepository }: UpdateSeedLotDependencies) {
    this.seedLotRepository = seedLotRepository;
  }

  async execute(
    input: UpdateSeedLotInput,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<SeedLot> {
    const seedLot = ensureFound(
      await this.seedLotRepository.findOwnedActiveById(input.id, input.userId),
      'SeedLot',
      input.id
    );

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
