import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import {
  DomainConflictException,
  DomainNotFoundException
} from '../../../../shared/domain/errors/index.js';
import type { GreenhouseRepository } from '../../../Greenhouses/domain/repositories/interfaces/GreenhouseRepository.js';
import { readLocationLayout } from '../../../Locations/application/useCases/readLocationLayout.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import { canvasConflicts } from '../../../Locations/domain/services/canvasConflicts.js';
import {
  type CanvasWall,
  placeAmongGreenhouses,
  placedWalls
} from '../../../Locations/domain/services/canvasRules.js';
import type { SeedLotLookup } from '../../../PlantInstances/application/queries/index.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import { sowCropCopies } from '../../../PlantInstances/domain/services/sowCropCopies.js';
import type { SeedLotId } from '../../../SeedLots/domain/SeedLotId.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedRepository } from '../../domain/repositories/interfaces/BedRepository.js';
import { bedCopyNames } from '../../domain/services/bedCopyNames.js';
import {
  BedFootprint,
  type PlacedFigure
} from '../../domain/services/spatial/BedFootprint.js';
import type { BedWithCrops } from './attachCrops.js';
import type { CopyBedInput } from './interfaces/CopyBedInput.js';
import { toBedGeographicSnapshot } from './toBedGeographicSnapshot.js';

export type CopyBedDependencies = {
  bedRepository: BedRepository;
  locationRepository: LocationRepository;
  greenhouseRepository: GreenhouseRepository;
  plantInstanceRepository: PlantInstanceRepository;
  seedLotLookup: SeedLotLookup;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

export type CopyBedResult = {
  copies: BedWithCrops[];
  layoutTag: {
    version: number;
    digest: number;
  };
};

type CropsToCopy = {
  crops: PlantInstance[];
  liveSeedLotIds: ReadonlySet<SeedLotId>;
};

export class CopyBed {
  private readonly bedRepository: BedRepository;
  private readonly locationRepository: LocationRepository;
  private readonly greenhouseRepository: GreenhouseRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly seedLotLookup: SeedLotLookup;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    bedRepository,
    locationRepository,
    greenhouseRepository,
    plantInstanceRepository,
    seedLotLookup,
    unitOfWork,
    clock
  }: CopyBedDependencies) {
    this.bedRepository = bedRepository;
    this.locationRepository = locationRepository;
    this.greenhouseRepository = greenhouseRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.seedLotLookup = seedLotLookup;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    input: CopyBedInput,
    user: UserSessionInfo
  ): Promise<CopyBedResult> {
    const { originalBed, cropsToCopy, location, userBeds } =
      await this.readPrerequisites(input.bedId, input.includeCrops, user.id);

    await this.assertCopyIdsAvailable(input.copies);

    const copiesWithCrops = this.buildCopiesWithCrops(
      input,
      originalBed,
      cropsToCopy,
      location,
      userBeds.map((bed) => bed.name.value),
      user.username
    );

    this.assertNoSpatialOverlap(
      copiesWithCrops.map((item) => item.bed),
      userBeds,
      location.id
    );
    await this.settleInGreenhouses(
      copiesWithCrops.map((item) => item.bed),
      location.id,
      user
    );

    await this.persistCopiesAndCrops(originalBed, location, copiesWithCrops);

    const layoutTag = await this.readLayoutTag(location.id, user.id);

    return {
      copies: copiesWithCrops.map(({ bed, crops }) => ({
        bed,
        cropIds: crops
          .map((crop) => crop.id)
          .toSorted((a, b) => a.localeCompare(b))
      })),
      layoutTag
    };
  }

  private async readPrerequisites(
    bedId: string,
    includeCrops: boolean,
    userId: string
  ): Promise<{
    originalBed: Bed;
    cropsToCopy: CropsToCopy;
    location: Location;
    userBeds: Bed[];
  }> {
    const originalBed = ensureFound(
      await this.bedRepository.findOwnedActiveById(bedId, userId),
      'Bed',
      bedId
    );

    if (!originalBed.locationId) {
      throw new DomainNotFoundException(
        `Location not found: ${originalBed.id}`
      );
    }

    const location = ensureFound(
      await this.locationRepository.findOwnedActiveById(
        originalBed.locationId,
        userId
      ),
      'Location',
      originalBed.locationId
    );

    const userBeds = await this.bedRepository.findByUserId(userId);

    const activeCrops = includeCrops
      ? await this.plantInstanceRepository.findActiveByBedId(bedId, userId)
      : [];
    const crops = activeCrops.filter((crop) => crop.isLiving());
    const liveSeedLotIds = await this.findLiveSeedLotIds(crops, userId);

    return {
      originalBed,
      cropsToCopy: { crops, liveSeedLotIds },
      location,
      userBeds
    };
  }

  private async findLiveSeedLotIds(
    crops: readonly PlantInstance[],
    userId: string
  ): Promise<ReadonlySet<SeedLotId>> {
    const sownFrom = [
      ...new Set(
        crops.flatMap((crop) =>
          crop.seedLotId === undefined ? [] : [crop.seedLotId]
        )
      )
    ];
    if (sownFrom.length === 0) return new Set();

    const liveLots = await this.seedLotLookup.findLiveOwnedByIds(
      sownFrom,
      userId
    );
    return new Set(liveLots.map((lot) => lot.id));
  }

  private async assertCopyIdsAvailable(
    copies: CopyBedInput['copies']
  ): Promise<void> {
    const requestedIds = copies.map((copy) => copy.id);
    const existingIds = await this.bedRepository.findExistingIds(requestedIds);

    if (existingIds.length > 0) {
      const conflictingId = existingIds[0]!;
      throw new DomainConflictException('Bed id already in use', {
        bedId: conflictingId
      });
    }
  }

  private buildCopiesWithCrops(
    input: CopyBedInput,
    originalBed: Bed,
    { crops: originalCrops, liveSeedLotIds }: CropsToCopy,
    location: Location,
    takenNames: string[],
    actor: string
  ): Array<{ bed: Bed; crops: PlantInstance[] }> {
    const names = bedCopyNames(
      originalBed.name.value,
      takenNames,
      input.copies.length
    );
    const geographicSnapshot = toBedGeographicSnapshot(location);
    const at = this.clock();
    const sownAt = CalendarDate.utcDayOf(at);

    return input.copies.map((requestedCopy, index) => {
      const name = names[index] ?? `${originalBed.name.value} ${index + 2}`;
      const copy = originalBed.copyAs(
        {
          id: requestedCopy.id,
          name,
          position: requestedCopy.position
        },
        geographicSnapshot,
        location.northAngle,
        actor,
        at
      );

      const crops = sowCropCopies(originalCrops, {
        bedId: copy.id,
        bedType: copy.bedType,
        liveSeedLotIds,
        sownAt,
        actor,
        at
      });

      return { bed: copy, crops };
    });
  }

  private assertNoSpatialOverlap(
    copies: Bed[],
    userBeds: Bed[],
    locationId: string
  ): void {
    const placedBeds = userBeds.filter(
      (bed) =>
        bed.locationId === locationId &&
        bed.position !== undefined &&
        !bed.isDeleted
    );

    const existingFootprints: PlacedFigure[] = placedBeds.map((bed) => ({
      id: bed.id,
      figure: bed.footprintAt(bed.position!, bed.rotation ?? 0)
    }));

    for (const [index, copy] of copies.entries()) {
      const copyFigure = copy.footprintAt(copy.position!, copy.rotation ?? 0);
      const overlap = BedFootprint.firstOverlap(copyFigure, existingFootprints);

      if (overlap) {
        throw new DomainConflictException(
          'Bed placement collides with another placed bed',
          {
            conflictType: 'bedOverlap',
            bedId: overlap.id,
            copyIndex: String(index)
          }
        );
      }

      existingFootprints.push({ id: copy.id, figure: copyFigure });
    }
  }

  private async settleInGreenhouses(
    copies: Bed[],
    locationId: string,
    user: UserSessionInfo
  ): Promise<void> {
    const walls = placedWalls(
      await this.greenhouseRepository.findActiveByLocation(locationId, user.id)
    );
    const at = this.clock();

    for (const [index, copy] of copies.entries()) {
      this.settleCopy(copy, index, walls, user.username, at);
    }
  }

  private settleCopy(
    copy: Bed,
    index: number,
    walls: readonly CanvasWall[],
    actor: string,
    at: Date
  ): void {
    const placement = placeAmongGreenhouses(
      copy.footprintAt(copy.position!, copy.rotation ?? 0),
      walls
    );

    if (placement.kind === 'crossing') {
      throw canvasConflicts.structureBoundary({
        bedId: copy.id,
        greenhouseId: placement.greenhouseId,
        copyIndex: String(index)
      });
    }
    if (placement.kind === 'inside') copy.enterGreenhouse(actor, at);
  }

  private async persistCopiesAndCrops(
    originalBed: Bed,
    location: Location,
    copiesWithCrops: Array<{ bed: Bed; crops: PlantInstance[] }>
  ): Promise<void> {
    await this.unitOfWork.run(async () => {
      await this.bedRepository.confirmVersion(
        originalBed.id,
        originalBed.version
      );
      await this.locationRepository.conditionalIncrementVersion(
        location.id,
        location.version
      );
      await this.bedRepository.saveMany(
        copiesWithCrops.map((item) => item.bed)
      );

      const allCrops = copiesWithCrops.flatMap((item) => item.crops);
      if (allCrops.length > 0) {
        await this.plantInstanceRepository.saveMany(allCrops);
      }
    });
  }

  private async readLayoutTag(
    locationId: string,
    userId: string
  ): Promise<{ version: number; digest: number }> {
    const { layout, digest } = await readLocationLayout(
      {
        locationRepository: this.locationRepository,
        bedRepository: this.bedRepository,
        greenhouseRepository: this.greenhouseRepository,
        plantInstanceRepository: this.plantInstanceRepository
      },
      locationId,
      userId
    );

    return {
      version: layout.location.version,
      digest
    };
  }
}
