import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';

export type GetSeedLotByIdDependencies = {
  gardenAccess: GardenAccess;
};

export class GetSeedLotById {
  private readonly gardenAccess: GardenAccess;

  constructor({ gardenAccess }: GetSeedLotByIdDependencies) {
    this.gardenAccess = gardenAccess;
  }

  async execute(id: string, userId: string): Promise<SeedLot> {
    const { record: seedLot } = await this.gardenAccess.openSeedLot(id, userId);

    return seedLot;
  }
}
