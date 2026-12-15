import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { GreenhouseRepository } from '../../domain/repositories/interfaces/GreenhouseRepository.js';
import {
  findGreenhouseToChange,
  type GreenhouseAddress
} from './findOwnedCanvas.js';

export type DeleteGreenhouseDependencies = {
  greenhouseRepository: GreenhouseRepository;
  locationRepository: LocationRepository;
  unitOfWork: UnitOfWork;
};

/** Soft delete only: the beds it held stay where they are, as they are. */
export class DeleteGreenhouse {
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly locationRepository: LocationRepository;
  private readonly unitOfWork: UnitOfWork;

  constructor({
    greenhouseRepository,
    locationRepository,
    unitOfWork
  }: DeleteGreenhouseDependencies) {
    this.greenhouseRepository = greenhouseRepository;
    this.locationRepository = locationRepository;
    this.unitOfWork = unitOfWork;
  }

  async execute(
    address: GreenhouseAddress,
    user: string,
    expectedVersions: readonly number[]
  ): Promise<void> {
    const { location, greenhouse } = await findGreenhouseToChange(
      {
        locationRepository: this.locationRepository,
        greenhouseRepository: this.greenhouseRepository
      },
      address,
      expectedVersions
    );
    const before = greenhouse.toPrimitives();
    greenhouse.markAsDeleted(user, new Date());

    await this.unitOfWork.run(async () => {
      if (before.position !== undefined) {
        await this.locationRepository.conditionalIncrementVersion(
          location.id,
          location.version
        );
      }
      await this.greenhouseRepository.updateWithDiff(
        before,
        greenhouse.toPrimitives()
      );
    });
  }
}
