import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { WriteOutcome } from '../../../../shared/domain/repositories/WriteOutcome.js';
import type { GreenhouseRepository } from '../../../Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import { ensureSameOwner } from '../../../LocationSharing/application/services/accessGuards.js';
import type {
  GardenAccess,
  Opened
} from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { CropSpatialService } from '../../../PlantInstances/domain/services/CropSpatialService.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedPrimitives } from '../../domain/entities/types/BedPrimitives.js';
import type { BedRepository } from '../../domain/repositories/interfaces/BedRepository.js';
import { bedDomainMapper } from '../../mappers/bedDomainMapper.js';
import { bedInputMapper } from '../../mappers/bedInputMapper.js';
import { attachCropsToBed, type BedWithCrops } from './attachCrops.js';
import type { UpdateBedInput } from './interfaces/UpdateBedInput.js';
import {
  type BedCanvasRequest,
  hasOutlineChanged,
  settleBedCanvas
} from './settleBedCanvas.js';
import { toBedGeographicSnapshot } from './toBedGeographicSnapshot.js';

export type UpdateBedDependencies = {
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  locationRepository: LocationRepository;
  cropSpatialService: CropSpatialService;
  greenhouseRepository: GreenhouseRepository;
  unitOfWork: UnitOfWork;
};

export class UpdateBed {
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly locationRepository: LocationRepository;
  private readonly cropSpatialService: CropSpatialService;
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly unitOfWork: UnitOfWork;

  constructor({
    gardenAccess,
    bedRepository,
    plantInstanceRepository,
    locationRepository,
    cropSpatialService,
    greenhouseRepository,
    unitOfWork
  }: UpdateBedDependencies) {
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.locationRepository = locationRepository;
    this.cropSpatialService = cropSpatialService;
    this.greenhouseRepository = greenhouseRepository;
    this.unitOfWork = unitOfWork;
  }

  async execute(
    input: UpdateBedInput,
    user: UserSessionInfo,
    expectedVersions: readonly number[]
  ): Promise<BedWithCrops> {
    const { record: bed, ownerId } = await this.gardenAccess.openBed(
      input.id,
      user.id
    );
    const destination = await this.openDestination(input.locationId, user.id);
    if (destination !== undefined) ensureSameOwner([{ ownerId }, destination]);
    ensureVersion(bed.version, expectedVersions, 'Bed', input.id);

    const changes = bedInputMapper.toChanges(input);
    const before = bedDomainMapper.toPrimitives(bed);
    // One timestamp for the whole request, whatever fields it touches.
    const at = new Date();

    // Only the fields sent are touched: `{}` leaves the bed and its audit data
    // as they are.
    if (changes.name !== undefined) {
      bed.rename(changes.name, user.username, at);
    }
    if (Object.keys(changes.geometry).length > 0) {
      bed.reshape(changes.geometry, user.username, at);
    }
    if (Object.keys(changes.classification).length > 0) {
      bed.reclassify(changes.classification, user.username, at);
    }
    if (destination !== undefined) {
      bed.relocate(
        destination.record.id,
        toBedGeographicSnapshot(destination.record),
        user.username,
        at
      );
    }

    const location = await this.settleSpatialChanges(bed, {
      before,
      changes,
      userId: ownerId,
      actor: user.username,
      at
    });
    await this.write(bed, before, location, ownerId);

    return attachCropsToBed(this.plantInstanceRepository, bed, ownerId, {
      embedCrops: false
    });
  }

  private async settleSpatialChanges(
    bed: Bed,
    request: BedCanvasRequest
  ): Promise<Location | undefined> {
    const { before, userId } = request;
    if (hasOutlineChanged(before, bedDomainMapper.toPrimitives(bed))) {
      await this.assertCropsStayInside(bed, userId);
    }

    return settleBedCanvas(
      {
        bedRepository: this.bedRepository,
        locationRepository: this.locationRepository,
        greenhouseRepository: this.greenhouseRepository
      },
      bed,
      request
    );
  }

  private async assertCropsStayInside(bed: Bed, userId: string): Promise<void> {
    const crops = await this.plantInstanceRepository.findActiveByBedId(
      bed.id,
      userId
    );

    this.cropSpatialService.assertCropsInside({
      bed: bed.outline,
      crops: crops.map((crop) => ({
        id: crop.id,
        position: crop.position && { x: crop.position.x, y: crop.position.y }
      }))
    });
  }

  private async write(
    bed: Bed,
    before: BedPrimitives,
    location: Location | undefined,
    userId: string
  ): Promise<void> {
    const after = bedDomainMapper.toPrimitives(bed);
    // Always called: an empty diff is still confirmed against storage.
    const update = (): Promise<WriteOutcome> =>
      this.bedRepository.updateWithDiff(before, after);

    const outcome =
      location === undefined
        ? await update()
        : await this.unitOfWork.run(async () => {
            if (before.locationId && before.locationId !== bed.locationId) {
              const originLocation =
                await this.locationRepository.findOwnedActiveById(
                  before.locationId,
                  userId
                );
              if (originLocation) {
                await this.locationRepository.conditionalIncrementVersion(
                  originLocation.id,
                  originLocation.version
                );
              }
            }
            await this.locationRepository.conditionalIncrementVersion(
              location.id,
              location.version
            );
            return update();
          });

    bed.syncVersion(outcome);
  }

  /** Opened on its own: the owner of the bed can have locations that are not shared. */
  private async openDestination(
    locationId: string | null | undefined,
    userId: string
  ): Promise<Opened<Location> | undefined> {
    if (locationId === undefined) return undefined;
    if (locationId === null) {
      throw new InvalidArgumentException(
        'Bed cannot be unlinked from a location'
      );
    }

    return this.gardenAccess.openLocation(locationId, userId);
  }
}
