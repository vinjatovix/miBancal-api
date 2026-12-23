import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { Greenhouse } from '../../domain/entities/Greenhouse.js';
import type { GreenhousePrimitives } from '../../domain/entities/types/GreenhousePrimitives.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import { greenhouseInputMapper } from '../../mappers/greenhouseInputMapper.js';
import { checkGreenhouseOnCanvas } from './checkGreenhouseOnCanvas.js';
import { findGreenhouseToChange } from './findOwnedCanvas.js';
import type { UpdateGreenhouseInput } from './interfaces/UpdateGreenhouseInput.js';

export type UpdateGreenhouseDependencies = {
  gardenAccess: GardenAccess;
  greenhouseRepository: GreenhouseRepository;
  locationRepository: LocationRepository;
  bedRepository: BedRepository;
  unitOfWork: UnitOfWork;
};

const applyPlacement = (
  greenhouse: Greenhouse,
  { position, rotation }: UpdateGreenhouseInput,
  actor: string,
  at: Date
): void => {
  if (position === null) {
    greenhouse.unplace(actor, at);
    return;
  }
  if (position === undefined && rotation === undefined) return;

  const nextPosition = position ?? greenhouse.position;
  if (nextPosition === undefined) {
    throw new InvalidArgumentException(
      'Position must be provided when setting rotation for unplaced greenhouse',
      { position: 'is required to rotate an unplaced greenhouse' }
    );
  }

  greenhouse.place(nextPosition, rotation ?? greenhouse.rotation, actor, at);
};

const applyChanges = (
  greenhouse: Greenhouse,
  input: UpdateGreenhouseInput,
  actor: string,
  at: Date
): void => {
  if (input.name !== undefined) greenhouse.rename(input.name, actor, at);
  greenhouse.resize(greenhouseInputMapper.toSizeChanges(input), actor, at);
  applyPlacement(greenhouse, input, actor, at);
};

export class UpdateGreenhouse {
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
  }: UpdateGreenhouseDependencies) {
    this.gardenAccess = gardenAccess;
    this.greenhouseRepository = greenhouseRepository;
    this.locationRepository = locationRepository;
    this.bedRepository = bedRepository;
    this.unitOfWork = unitOfWork;
  }

  async execute(
    input: UpdateGreenhouseInput,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<Greenhouse> {
    const { location, greenhouse } = await findGreenhouseToChange(
      {
        gardenAccess: this.gardenAccess,
        greenhouseRepository: this.greenhouseRepository
      },
      input,
      expectedVersions
    );
    const before = greenhouse.toPrimitives();
    const at = new Date();

    applyChanges(greenhouse, input, user, at);

    if (greenhouse.touchesCanvas(before)) {
      await this.writeOnCanvas(location, greenhouse, before, user, at);
    } else {
      greenhouse.syncVersion(
        await this.greenhouseRepository.updateWithDiff(
          before,
          greenhouse.toPrimitives()
        )
      );
    }

    return greenhouse;
  }

  private async writeOnCanvas(
    location: Location,
    greenhouse: Greenhouse,
    before: GreenhousePrimitives,
    actor: string,
    at: Date
  ): Promise<void> {
    const beds = await checkGreenhouseOnCanvas(
      {
        greenhouseRepository: this.greenhouseRepository,
        bedRepository: this.bedRepository
      },
      greenhouse,
      actor,
      at
    );

    const outcome = await this.unitOfWork.run(async () => {
      await this.locationRepository.conditionalIncrementVersion(
        location.id,
        location.version
      );
      const written = await this.greenhouseRepository.updateWithDiff(
        before,
        greenhouse.toPrimitives()
      );
      await this.bedRepository.updateCanvasStates(beds);

      return written;
    });

    greenhouse.syncVersion(outcome);
  }
}
