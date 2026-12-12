import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { SeedLot } from '../../domain/entities/SeedLot.js';
import type { SeedLotRepository } from '../../domain/repositories/interfaces/SeedLotRepository.js';
import { seedLotInputMapper } from '../../mappers/seedLotInputMapper.js';
import type { CreateSeedLotInput } from './interfaces/CreateSeedLotInput.js';

export type CreateSeedLotDependencies = {
  seedLotRepository: SeedLotRepository;
  plantRepository: PlantRepository;
};

export class CreateSeedLot {
  private readonly seedLotRepository: SeedLotRepository;
  private readonly plantRepository: PlantRepository;

  constructor({
    seedLotRepository,
    plantRepository
  }: CreateSeedLotDependencies) {
    this.seedLotRepository = seedLotRepository;
    this.plantRepository = plantRepository;
  }

  async execute(input: CreateSeedLotInput, user: string): Promise<SeedLot> {
    const seedLot = seedLotInputMapper.fromCreateInputToDomain(input, user);

    await this.assertPlantIsLive(input.plantId);
    await this.seedLotRepository.create(seedLot);

    return seedLot;
  }

  // An unknown plant is a wrong value in the request body, not a missing
  // resource of the route, so it answers 400 on the field.
  private async assertPlantIsLive(plantId: string): Promise<void> {
    const plant = await this.plantRepository.findActiveById(plantId);

    if (plant === null) {
      throw new InvalidArgumentException('Seed lot plant does not exist', {
        plantId: 'must be an existing plant'
      });
    }
  }
}
