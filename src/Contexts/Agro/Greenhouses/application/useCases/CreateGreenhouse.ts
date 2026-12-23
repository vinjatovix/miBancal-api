import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { DomainConflictException } from '../../../../shared/domain/errors/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import { greenhouseInputMapper } from '../../mappers/greenhouseInputMapper.js';
import { checkGreenhouseOnCanvas } from './checkGreenhouseOnCanvas.js';
import type { CreateGreenhouseInput } from './interfaces/CreateGreenhouseInput.js';

export type CreateGreenhouseDependencies = {
  gardenAccess: GardenAccess;
  greenhouseRepository: GreenhouseRepository;
  locationRepository: LocationRepository;
  bedRepository: BedRepository;
  unitOfWork: UnitOfWork;
};

export class CreateGreenhouse {
  private readonly gardenAccess: GardenAccess;
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly locationRepository: LocationRepository;
  private readonly bedRepository: BedRepository;
  private readonly unitOfWork: UnitOfWork;

  constructor({
    gardenAccess,
    greenhouseRepository,
    locationRepository,
    bedRepository,
    unitOfWork
  }: CreateGreenhouseDependencies) {
    this.gardenAccess = gardenAccess;
    this.greenhouseRepository = greenhouseRepository;
    this.locationRepository = locationRepository;
    this.bedRepository = bedRepository;
    this.unitOfWork = unitOfWork;
  }

  async execute(
    input: CreateGreenhouseInput,
    user: string
  ): Promise<Greenhouse> {
    const { record: location, ownerId } = await this.gardenAccess.openLocation(
      input.locationId,
      input.userId
    );
    await this.assertIdAvailable(input.id);
    const greenhouse = greenhouseInputMapper.fromCreateInputToDomain(
      { ...input, userId: ownerId },
      user
    );

    if (greenhouse.position === undefined) {
      await this.greenhouseRepository.create(greenhouse);
    } else {
      await this.createOnCanvas(location, greenhouse, user);
    }

    return greenhouse;
  }

  private async createOnCanvas(
    location: Location,
    greenhouse: Greenhouse,
    actor: string
  ): Promise<void> {
    const beds = await checkGreenhouseOnCanvas(
      {
        greenhouseRepository: this.greenhouseRepository,
        bedRepository: this.bedRepository
      },
      greenhouse,
      actor,
      new Date()
    );

    await this.unitOfWork.run(async () => {
      await this.locationRepository.conditionalIncrementVersion(
        location.id,
        location.version
      );
      await this.greenhouseRepository.create(greenhouse);
      await this.bedRepository.updateCanvasStates(beds);
    });
  }

  private async assertIdAvailable(id: string): Promise<void> {
    const used = await this.greenhouseRepository.findExistingIds([id]);

    if (used.length > 0) {
      throw new DomainConflictException('Greenhouse id already in use', {
        greenhouseId: id
      });
    }
  }
}
