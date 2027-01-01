import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import {
  CropEndReason,
  type CropStart,
  type PlantInstancePrimitives
} from '../../domain/entities/types/index.js';
import { createPlantInstanceId } from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type { CropStartLog } from '../interfaces/CropStartLog.js';
import type { ThinnedCrop, ThinningLog } from '../interfaces/ThinningLog.js';
import { cropStartChangesOf } from '../services/cropStartChangesOf.js';
import { atBatchItem } from './atBatchItem.js';
import { type CropEndingInput, parseCropEnding } from './parseCropEnding.js';
import { validatePlantInstanceBatch } from './validatePlantInstanceBatch.js';

export type RemovePlantInstanceBatchItemInput = CropEndingInput & {
  id: string;
  version: number;
};

export type RemovePlantInstanceBatchInput = {
  items: RemovePlantInstanceBatchItemInput[];
};

export type RemovePlantInstanceBatchDependencies = {
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
  eventBus: EventBus;
  cropStartLog: CropStartLog;
  thinningLog: ThinningLog;
  clock: () => Date;
};

export class RemovePlantInstanceBatch {
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly eventBus: EventBus;
  private readonly cropStartLog: CropStartLog;
  private readonly thinningLog: ThinningLog;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    bedRepository,
    plantInstanceRepository,
    unitOfWork,
    eventBus,
    cropStartLog,
    thinningLog,
    clock
  }: RemovePlantInstanceBatchDependencies) {
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.unitOfWork = unitOfWork;
    this.eventBus = eventBus;
    this.cropStartLog = cropStartLog;
    this.thinningLog = thinningLog;
    this.clock = clock;
  }

  async execute(
    input: RemovePlantInstanceBatchInput,
    user: UserSessionInfo
  ): Promise<void> {
    const { bed, ownerId, cropsMap } = await validatePlantInstanceBatch({
      items: input.items,
      userId: user.id,
      gardenAccess: this.gardenAccess,
      bedRepository: this.bedRepository
    });

    const at = this.clock();
    const removals: Array<{
      current: PlantInstancePrimitives;
      crop: PlantInstance;
      startBefore: CropStart | undefined;
    }> = [];

    for (const [index, item] of input.items.entries()) {
      const crop = cropsMap.get(createPlantInstanceId(item.id))!;
      const current = crop.toPrimitives();
      const startBefore = crop.start;
      atBatchItem(index, () => {
        crop.markAsRemoved(parseCropEnding(item), user.username, at);
      });
      removals.push({ current, crop, startBefore });
    }

    const diffs = removals.map(({ current, crop }) => ({
      current,
      updated: crop.toPrimitives()
    }));
    const startChanges = cropStartChangesOf(removals, at);
    const thinned: ThinnedCrop[] = [];
    for (const { crop } of removals) {
      if (
        crop.endReason === CropEndReason.THINNED &&
        crop.endedAt !== undefined
      ) {
        thinned.push({
          id: crop.id,
          plantId: crop.plantId,
          endedAt: crop.endedAt
        });
      }
    }
    // Pulled before `run` because the unit of work may retry its callback.
    const events = removals.flatMap(({ crop }) => crop.pullDomainEvents());

    await this.unitOfWork.run(async () => {
      await this.bedRepository.conditionalIncrementVersion(bed.id, bed.version);
      // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      for (const { current, updated } of diffs) {
        await this.plantInstanceRepository.updateWithDiff(current, updated);
      }
      if (startChanges.length > 0) {
        await this.cropStartLog.follow({
          ownerId,
          actor: user.username,
          at,
          crops: startChanges
        });
      }
      if (thinned.length > 0) {
        await this.thinningLog.record({
          ownerId,
          actor: user.username,
          at,
          bedId: bed.id,
          crops: thinned
        });
      }
      await this.eventBus.publish(events);
    });
  }
}
