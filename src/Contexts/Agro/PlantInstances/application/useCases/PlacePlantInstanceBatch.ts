import {
  CalendarDate,
  Coordinates
} from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { DomainNotFoundException } from '../../../../shared/domain/errors/index.js';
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
import { checkSeedLots, type SeedLotClaim } from './assertSeedLotsMatch.js';
import { atBatchItem } from './atBatchItem.js';
import { loadPlacedNeighbors } from './loadPlacedNeighbors.js';
import {
  type BoughtSeedlingPlacementInput,
  parseBoughtSeedlingPlacement
} from './parseBoughtSeedlingPlacement.js';
import { parseSeedSource } from './parseSeedingChanges.js';

export type PlacePlantInstanceBatchItemInput = {
  id: string;
  plantId: string;
  position?: { x: number; y: number } | undefined;
  growthStatus?: CropGrowthStatus | undefined;
  sownAt: string;
  boughtSeedling?: BoughtSeedlingPlacementInput | undefined;
  seedLotId?: string | undefined;
  holeId?: string | undefined;
  sownHere?: boolean | undefined;
  variety?: string | null | undefined;
  notes?: string | null | undefined;
};

export type PlacePlantInstanceBatchInput = {
  bedId: string;
  items: PlacePlantInstanceBatchItemInput[];
};

export type PlacePlantInstanceBatchDependencies = {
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

export class PlacePlantInstanceBatch {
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
  }: PlacePlantInstanceBatchDependencies) {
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
    input: PlacePlantInstanceBatchInput,
    user: UserSessionInfo
  ): Promise<PlantInstance[]> {
    const itemsWithDays = input.items.map((item, index) => ({
      item,
      sownAt: CalendarDate.parse(item.sownAt, `items.${index}.sownAt`),
      boughtSeedling: parseBoughtSeedlingPlacement(
        item.boughtSeedling,
        `items.${index}.`
      ),
      seedSource: atBatchItem(index, () => parseSeedSource(item))
    }));
    const { record: bed, ownerId } = await this.gardenAccess.openBed(
      input.bedId,
      user.id
    );

    const uniquePlantIds = [
      ...new Set(input.items.map((item) => item.plantId))
    ].map((id) => createPlantId(id));
    const plants = await this.plantRepository.findByIds(uniquePlantIds);
    const activePlantsMap = new Map(
      plants.filter((p) => !p.isDeleted()).map((p) => [p.id, p])
    );

    for (const plantId of uniquePlantIds) {
      if (!activePlantsMap.has(plantId)) {
        throw new DomainNotFoundException(`Plant not found: ${plantId}`);
      }
    }

    await checkSeedLots(
      this.seedLotLookup,
      itemsWithDays.flatMap(({ item, seedSource }, index): SeedLotClaim[] =>
        seedSource.seedLotId === undefined
          ? []
          : [
              {
                seedLotId: seedSource.seedLotId,
                plantId: createPlantId(item.plantId),
                field: `items.${index}.seedLotId`
              }
            ]
      ),
      ownerId
    );

    const hasPlacedItems = input.items.some(
      (item) => item.position !== undefined
    );

    if (hasPlacedItems) {
      const existingCrops = await loadPlacedNeighbors(
        this.plantInstanceRepository,
        this.plantRepository,
        { bedId: bed.id, userId: ownerId }
      );

      const spatialItems = input.items.map((item, index) => {
        const plant = activePlantsMap.get(createPlantId(item.plantId))!;
        return {
          itemIndex: index,
          id: item.id,
          position: item.position,
          vitalRadiusCm: plant.traits.spacingCm.min / 2
        };
      });

      this.cropSpatialService.validateBatchPlacement({
        bed: bed.outline,
        items: spatialItems,
        existingCrops,
        rule: placementRuleFor(bed.bedType)
      });
    }

    const at = this.clock();
    const metadata = Metadata.create(user.username, at);

    const instances = itemsWithDays.map(
      ({ item, sownAt, boughtSeedling, seedSource }, index) =>
        atBatchItem(index, () => {
          const instance = PlantInstance.create({
            id: createPlantInstanceId(item.id),
            userId: createUserId(ownerId),
            bedId: createBedId(bed.id),
            plantId: createPlantId(item.plantId),
            position: item.position
              ? new Coordinates(item.position.x, item.position.y)
              : undefined,
            growthStatus:
              item.growthStatus ??
              defaultGrowthStatusFor(bed.bedType, boughtSeedling),
            instanceStatus: PlantInstanceLifecycleStatus.ACTIVE,
            sownAt,
            ...(boughtSeedling !== undefined && { boughtSeedling }),
            ...seedSource,
            ...(item.sownHere && { sownHere: true }),
            ...(item.variety ? { variety: item.variety } : {}),
            ...(item.notes ? { notes: item.notes } : {}),
            metadata,
            version: 0
          });
          instance.assertConfirmedSowingStarted(at);

          return instance;
        })
    );
    const startChanges = cropStartChangesOf(
      instances.map((crop) => ({ crop })),
      at
    );

    await this.unitOfWork.run(async () => {
      await this.bedRepository.conditionalIncrementVersion(bed.id, bed.version);
      await this.plantInstanceRepository.saveMany(instances);
      if (startChanges.length > 0) {
        await this.cropStartLog.follow({
          ownerId,
          actor: user.username,
          at,
          crops: startChanges
        });
      }
    });

    return instances;
  }
}
