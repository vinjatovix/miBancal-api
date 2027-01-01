import {
  CalendarDate,
  Coordinates
} from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { Metadata } from '../../../../shared/domain/valueObject/Metadata.js';
import { createBedId } from '../../../Beds/domain/BedId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import { createPlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import { defaultGrowthStatusFor } from '../../domain/defaultGrowthStatusFor.js';
import { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  type CropGrowthStatus,
  PlantInstanceLifecycleStatus
} from '../../domain/entities/types/index.js';
import { createPlantInstanceId } from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import { placementRuleFor } from '../../domain/services/CropPlacementRule.js';
import type { CropSpatialService } from '../../domain/services/CropSpatialService.js';
import type { CropStartLog } from '../interfaces/CropStartLog.js';
import type { SeedLotLookup } from '../queries/index.js';
import { cropStartChangesOf } from '../services/cropStartChangesOf.js';
import { checkSeedLots } from './assertSeedLotsMatch.js';
import { loadPlacedNeighbors } from './loadPlacedNeighbors.js';
import {
  type BoughtSeedlingPlacementInput,
  parseBoughtSeedlingPlacement
} from './parseBoughtSeedlingPlacement.js';
import { parseSeedSource } from './parseSeedingChanges.js';

export type PlacePlantInstanceInput = {
  id: string;
  bedId: string;
  plantId: string;
  position?: { x: number; y: number } | undefined;
  growthStatus?: CropGrowthStatus | undefined;
  sownAt: string;
  boughtSeedling?: BoughtSeedlingPlacementInput | undefined;
  seedLotId?: string | undefined;
  holeId?: string | undefined;
  sownHere?: boolean | undefined;
  variety?: string | undefined;
  notes?: string | undefined;
};

export type PlacePlantInstanceDependencies = {
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
  plantInstanceRepository: PlantInstanceRepository;
  cropSpatialService: CropSpatialService;
  seedLotLookup: SeedLotLookup;
  unitOfWork: UnitOfWork;
  cropStartLog: CropStartLog;
  clock: () => Date;
};

export class PlacePlantInstance {
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantRepository: PlantRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly cropSpatialService: CropSpatialService;
  private readonly seedLotLookup: SeedLotLookup;
  private readonly unitOfWork: UnitOfWork;
  private readonly cropStartLog: CropStartLog;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    bedRepository,
    plantRepository,
    plantInstanceRepository,
    cropSpatialService,
    seedLotLookup,
    unitOfWork,
    cropStartLog,
    clock
  }: PlacePlantInstanceDependencies) {
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantRepository = plantRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.cropSpatialService = cropSpatialService;
    this.seedLotLookup = seedLotLookup;
    this.unitOfWork = unitOfWork;
    this.cropStartLog = cropStartLog;
    this.clock = clock;
  }

  async execute(
    input: PlacePlantInstanceInput,
    user: UserSessionInfo
  ): Promise<PlantInstance> {
    const sownAt = CalendarDate.parse(input.sownAt, 'sownAt');
    const boughtSeedling = parseBoughtSeedlingPlacement(
      input.boughtSeedling,
      ''
    );
    const seedSource = parseSeedSource(input);
    const { record: bed, ownerId } = await this.gardenAccess.openBed(
      input.bedId,
      user.id
    );

    const plant = ensureFound(
      await this.plantRepository.findActiveById(input.plantId),
      'Plant',
      input.plantId
    );

    await checkSeedLots(
      this.seedLotLookup,
      seedSource.seedLotId === undefined
        ? []
        : [
            {
              seedLotId: seedSource.seedLotId,
              plantId: plant.id,
              field: 'seedLotId'
            }
          ],
      ownerId
    );

    if (input.position !== undefined) {
      const existingCrops = await loadPlacedNeighbors(
        this.plantInstanceRepository,
        this.plantRepository,
        { bedId: bed.id, userId: ownerId }
      );

      this.cropSpatialService.validatePlacement({
        bed: bed.outline,
        proposed: {
          position: input.position,
          vitalRadiusCm: plant.traits.spacingCm.min / 2
        },
        existingCrops,
        rule: placementRuleFor(bed.bedType)
      });
    }

    const at = this.clock();
    const metadata = Metadata.create(user.username, at);

    const instance = PlantInstance.create({
      id: createPlantInstanceId(input.id),
      userId: createUserId(ownerId),
      bedId: createBedId(bed.id),
      plantId: createPlantId(plant.id),
      position: input.position
        ? new Coordinates(input.position.x, input.position.y)
        : undefined,
      growthStatus:
        input.growthStatus ??
        defaultGrowthStatusFor(bed.bedType, boughtSeedling),
      instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
      sownAt,
      ...(boughtSeedling !== undefined && { boughtSeedling }),
      ...seedSource,
      ...(input.sownHere && { sownHere: true }),
      ...(input.variety !== undefined && { variety: input.variety }),
      ...(input.notes !== undefined && { notes: input.notes }),
      metadata,
      version: 0
    });
    instance.assertConfirmedSowingStarted(at);
    const startChanges = cropStartChangesOf([{ crop: instance }], at);

    // Every rule is checked before the unit opens. Inside it, the bed version
    // raise and the insert commit together: a taken id rolls the raise back,
    // so a rejected crop never invalidates the bed ETag.
    await this.unitOfWork.run(async () => {
      await this.bedRepository.conditionalIncrementVersion(bed.id, bed.version);
      await this.plantInstanceRepository.save(instance);
      if (startChanges.length > 0) {
        await this.cropStartLog.follow({
          ownerId,
          actor: user.username,
          at,
          crops: startChanges
        });
      }
    });

    return instance;
  }
}
