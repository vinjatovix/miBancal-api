import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { Greenhouse } from '../../../Greenhouses/domain/entities/Greenhouse.js';
import type { GreenhouseRepository } from '../../../Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Location } from '../../domain/entities/Location.js';
import type { LocationRepository } from '../../domain/repositories/interfaces/LocationRepository.js';
import { checkCanvas } from '../../domain/services/canvasRules.js';
import {
  matchPlacements,
  type Placement,
  resultingBedFigures,
  resultingWalls
} from './layoutPlacements.js';
import { readLocationLayout } from './readLocationLayout.js';
import type { LocationLayoutResult } from './types/LocationLayoutDto.js';
import type { UpdateLocationLayoutInput } from './types/UpdateLocationLayoutDto.js';

export type UpdateLocationLayoutDependencies = {
  locationRepository: LocationRepository;
  bedRepository: BedRepository;
  greenhouseRepository: GreenhouseRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
};

type CanvasChanges = {
  readonly beds: readonly Bed[];
  readonly greenhouses: readonly Greenhouse[];
};

const placeGreenhouses = (
  placements: readonly Placement<Greenhouse>[],
  actor: string,
  at: Date
): Greenhouse[] =>
  placements.flatMap(({ target, item }) => {
    const before = target.metadata;

    if (item.position === null) target.unplace(actor, at);
    else {
      target.place(item.position, item.rotation ?? target.rotation, actor, at);
    }

    return target.metadata === before ? [] : [target];
  });

const placeBeds = (
  placements: readonly Placement<Bed>[],
  northAngle: number | undefined,
  actor: string,
  at: Date
): void => {
  for (const { target, item } of placements) {
    if (item.position === null) target.unplace(actor, at);
    else {
      target.place(
        item.position,
        item.rotation ?? target.rotation ?? 0,
        northAngle,
        actor,
        at
      );
    }
  }
};

/** Beds and greenhouses moved together: all of it is written, or nothing. */
export class UpdateLocationLayout {
  private readonly dependencies: UpdateLocationLayoutDependencies;

  constructor(dependencies: UpdateLocationLayoutDependencies) {
    this.dependencies = dependencies;
  }

  async execute(
    input: UpdateLocationLayoutInput,
    user: UserSessionInfo,
    expectedVersions: readonly number[]
  ): Promise<LocationLayoutResult> {
    const { locationId, userId } = input;
    const location = ensureFound(
      await this.dependencies.locationRepository.findOwnedActiveById(
        locationId,
        userId
      ),
      'Location',
      locationId
    );
    ensureVersion(location.version, expectedVersions, 'Location', locationId);

    const changes = await this.settleCanvas(location, input, user.username);
    await this.write(location, changes);

    return readLocationLayout(this.dependencies, locationId, userId);
  }

  private async settleCanvas(
    location: Location,
    input: UpdateLocationLayoutInput,
    actor: string
  ): Promise<CanvasChanges> {
    const { userId, locationId } = input;
    const beds = await this.dependencies.bedRepository.findByUserId(userId, {
      locationId
    });
    const greenhouses =
      await this.dependencies.greenhouseRepository.findActiveByLocation(
        locationId,
        userId
      );
    const bedPlacements = matchPlacements(beds, input.beds, 'Bed');
    const greenhousePlacements = matchPlacements(
      greenhouses,
      input.greenhouses,
      'Greenhouse'
    );

    const inside = checkCanvas({
      beds: resultingBedFigures(beds, bedPlacements),
      greenhouses: resultingWalls(greenhouses, greenhousePlacements)
    });

    const at = new Date();
    const changedGreenhouses = placeGreenhouses(
      greenhousePlacements,
      actor,
      at
    );
    placeBeds(bedPlacements, location.northAngle, actor, at);

    const named = new Set(input.beds.map(({ id }) => id));
    const changedBeds = beds.filter((bed) => {
      const enters = inside.has(bed.id) && bed.environment !== 'greenhouse';
      if (enters) bed.enterGreenhouse(actor, at);

      return enters || named.has(bed.id);
    });

    return { beds: changedBeds, greenhouses: changedGreenhouses };
  }

  private async write(
    location: Location,
    { beds, greenhouses }: CanvasChanges
  ): Promise<void> {
    const {
      locationRepository,
      greenhouseRepository,
      bedRepository,
      unitOfWork
    } = this.dependencies;

    await unitOfWork.run(async () => {
      await locationRepository.conditionalIncrementVersion(
        location.id,
        location.version
      );
      await greenhouseRepository.updateCanvasStates(greenhouses);
      await bedRepository.updateCanvasStates(beds);
    });
  }
}
