import {
  CalendarDate,
  Coordinates
} from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { WriteOutcome } from '../../../../shared/domain/repositories/WriteOutcome.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import { createPlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type {
  CropGrowthStatus,
  CropStart,
  PlantInstancePrimitives
} from '../../domain/entities/types/index.js';
import { createPlantInstanceId } from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import { placementRuleFor } from '../../domain/services/CropPlacementRule.js';
import type { CropSpatialService } from '../../domain/services/CropSpatialService.js';
import type { CropStartLog } from '../interfaces/CropStartLog.js';
import type { SeedLotLookup } from '../queries/index.js';
import { cropStartChangesOf } from '../services/cropStartChangesOf.js';
import { checkSeedLots } from './assertSeedLotsMatch.js';
import { atBatchItem } from './atBatchItem.js';
import { loadPlacedNeighbors } from './loadPlacedNeighbors.js';
import {
  type BoughtSeedlingChangeInput,
  parseBoughtSeedlingChange
} from './parseBoughtSeedlingChange.js';
import {
  newSeedLotClaim,
  parseSeedingChanges,
  type SeedingChangesInput
} from './parseSeedingChanges.js';
import { validatePlantInstanceBatch } from './validatePlantInstanceBatch.js';

export type UpdatePlantInstanceBatchItemInput = SeedingChangesInput & {
  id: string;
  version: number;
  position?: { x: number; y: number } | undefined;
  growthStatus?: CropGrowthStatus | undefined;
  sownAt?: string | undefined;
  boughtSeedling?: BoughtSeedlingChangeInput;
  sownHere?: boolean | undefined;
  variety?: string | null | undefined;
  notes?: string | null | undefined;
};

export type UpdatePlantInstanceBatchInput = {
  items: UpdatePlantInstanceBatchItemInput[];
};

function parseSowingDay(
  sownAt: string | undefined,
  index: number
): CalendarDate | undefined {
  return sownAt === undefined
    ? undefined
    : CalendarDate.parse(sownAt, `items.${index}.sownAt`);
}

function resolveItemPosition(
  itemPosition?: { x: number; y: number },
  cropPosition?: { x: number; y: number }
): { x: number; y: number } | undefined {
  if (itemPosition !== undefined) {
    return itemPosition;
  }
  if (cropPosition !== undefined) {
    return { x: cropPosition.x, y: cropPosition.y };
  }
  return undefined;
}

export type UpdatePlantInstanceBatchDependencies = {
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

export class UpdatePlantInstanceBatch {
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
  }: UpdatePlantInstanceBatchDependencies) {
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
    input: UpdatePlantInstanceBatchInput,
    user: UserSessionInfo
  ): Promise<PlantInstance[]> {
    const sowingDays = input.items.map((item, index) =>
      parseSowingDay(item.sownAt, index)
    );
    const seedlingChanges = input.items.map((item, index) =>
      parseBoughtSeedlingChange(item.boughtSeedling, `items.${index}.`)
    );
    const seedingChanges = input.items.map((item, index) =>
      parseSeedingChanges(item, `items.${index}.`)
    );
    const { bed, ownerId, foundCrops, cropsMap } =
      await validatePlantInstanceBatch({
        items: input.items,
        userId: user.id,
        gardenAccess: this.gardenAccess,
        bedRepository: this.bedRepository
      });

    await checkSeedLots(
      this.seedLotLookup,
      input.items.flatMap((item, index) =>
        newSeedLotClaim(
          cropsMap.get(createPlantInstanceId(item.id))!,
          seedingChanges[index]?.seedLotId,
          `items.${index}.seedLotId`
        )
      ),
      ownerId
    );

    const uniquePlantIds = [...new Set(foundCrops.map((c) => c.plantId))].map(
      (id) => createPlantId(id)
    );
    const plants = await this.plantRepository.findByIds(uniquePlantIds);
    const plantRadiusMap = new Map(
      plants.map((p) => [p.id, p.traits.spacingCm.min / 2])
    );

    const batchSpatialItems = input.items.map((item, index) => {
      const crop = cropsMap.get(createPlantInstanceId(item.id))!;
      const position = resolveItemPosition(item.position, crop.position);

      return {
        itemIndex: index,
        id: crop.id,
        position,
        vitalRadiusCm: plantRadiusMap.get(createPlantId(crop.plantId)) ?? 0
      };
    });

    const hasPositionUpdates = input.items.some(
      (item) => item.position !== undefined
    );
    const hasPlacedCrops = batchSpatialItems.some(
      (it) => it.position !== undefined
    );

    if (hasPositionUpdates && hasPlacedCrops) {
      const allBedCrops = await loadPlacedNeighbors(
        this.plantInstanceRepository,
        this.plantRepository,
        { bedId: bed.id, userId: ownerId }
      );

      this.cropSpatialService.validateBatchMovement({
        bed: bed.outline,
        items: batchSpatialItems,
        existingCrops: allBedCrops,
        excludeCropIds: new Set(foundCrops.map((c) => c.id)),
        rule: placementRuleFor(bed.bedType)
      });
    }

    const at = this.clock();
    const beforeAndAfter: Array<{
      current: PlantInstancePrimitives;
      updated: PlantInstancePrimitives;
      crop: PlantInstance;
      startBefore: CropStart | undefined;
      savesSeedling: boolean;
    }> = [];

    for (const [index, item] of input.items.entries()) {
      const crop = cropsMap.get(createPlantInstanceId(item.id))!;
      const currentPrimitives = crop.toPrimitives();
      const startBefore = crop.start;

      if (item.position !== undefined) {
        crop.moveTo(
          new Coordinates(item.position.x, item.position.y),
          user.username,
          at
        );
      }

      atBatchItem(index, () => {
        crop.updateDetails(
          {
            growthStatus: item.growthStatus,
            variety: item.variety,
            notes: item.notes,
            sownAt: sowingDays[index],
            boughtSeedling: seedlingChanges[index],
            sownHere: item.sownHere,
            ...seedingChanges[index]
          },
          user.username,
          at
        );
      });

      const updatedPrimitives = crop.toPrimitives();
      beforeAndAfter.push({
        current: currentPrimitives,
        updated: updatedPrimitives,
        crop,
        startBefore,
        savesSeedling: item.boughtSeedling !== undefined
      });
    }

    const startChanges = cropStartChangesOf(beforeAndAfter, at);
    const outcomes = await this.unitOfWork.run(async () => {
      const written: WriteOutcome[] = [];
      await this.bedRepository.conditionalIncrementVersion(bed.id, bed.version);
      // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      for (const { current, updated } of beforeAndAfter) {
        const outcome = await this.plantInstanceRepository.updateWithDiff(
          current,
          updated
        );
        written.push(outcome);
      }
      if (startChanges.length > 0) {
        await this.cropStartLog.follow({
          ownerId,
          actor: user.username,
          at,
          crops: startChanges
        });
      }

      return written;
    });

    beforeAndAfter.forEach(({ crop }, index) => {
      crop.syncVersion(outcomes[index] ?? 'written');
    });

    return beforeAndAfter.map(({ crop }) => crop);
  }
}
