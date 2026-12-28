import {
  type CalendarDate,
  Coordinates
} from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import type { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import {
  ensureOthersPlace,
  ensureOwner,
  ensureSameOwner
} from '../../../LocationSharing/application/services/accessGuards.js';
import type {
  GardenAccess,
  Opened
} from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import type { PlantInstance } from '../../domain/entities/PlantInstance.js';
import type { PlantInstancePrimitives } from '../../domain/entities/types/index.js';
import {
  HANDOVER_DAY_FIELD,
  parseHandoverDay
} from '../../domain/handoverDay.js';
import {
  createPlantInstanceId,
  type PlantInstanceId
} from '../../domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';
import type { CropSpatialService } from '../../domain/services/CropSpatialService.js';
import type { Handover, HandoverLog } from '../interfaces/HandoverLog.js';
import type { SeedLotLookup } from '../queries/SeedLotLookup.js';
import { loadLotVarieties } from '../services/lotVarieties.js';
import { toHandoverBed } from '../services/toHandoverBed.js';
import { assertBatchVersions } from './assertBatchVersions.js';
import { atBatchItem } from './atBatchItem.js';
import { checkArrivals } from './checkArrivals.js';
import { openBatchCrops } from './openBatchCrops.js';

export type HandOverPlantInstanceItemInput = {
  id: string;
  version: number;
  bedId: string;
  position?: { x: number; y: number } | undefined;
};

export type HandOverPlantInstancesInput = {
  handedOverAt: string;
  items: HandOverPlantInstanceItemInput[];
};

export type HandOverPlantInstancesDependencies = {
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  plantRepository: PlantRepository;
  plantInstanceRepository: PlantInstanceRepository;
  seedLotLookup: SeedLotLookup;
  cropSpatialService: CropSpatialService;
  handoverLog: HandoverLog;
  unitOfWork: UnitOfWork;
  eventBus: EventBus;
  clock: () => Date;
};

type RequestedHandover = {
  readonly index: number;
  readonly crop: PlantInstance;
  readonly origin: Bed;
  readonly target: Bed;
  readonly position?: { x: number; y: number } | undefined;
};

type ClosedCrop = {
  readonly current: PlantInstancePrimitives;
  readonly closed: PlantInstancePrimitives;
  readonly events: readonly DomainEvent[];
};

type CommittedHandover = {
  readonly giver: UserSessionInfo;
  readonly beds: readonly Bed[];
  readonly targetIds: readonly string[];
  readonly closedCrops: readonly ClosedCrop[];
  readonly arrivedCrops: PlantInstance[];
  readonly handover: Handover;
};

type OpenedBeds = ReadonlyMap<string, Opened<Bed>>;

const targetIdsOf = (
  items: readonly HandOverPlantInstanceItemInput[]
): string[] => [...new Set(items.map(({ bedId }) => bedId))];

const closed = (
  crop: PlantInstance,
  on: CalendarDate,
  giverName: string,
  at: Date
): ClosedCrop => {
  const current = crop.toPrimitives();
  crop.handOver(on, giverName, at);

  // Pulled before the unit of work because it may retry its callback.
  return {
    current,
    closed: crop.toPrimitives(),
    events: crop.pullDomainEvents()
  };
};

export class HandOverPlantInstances {
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly plantRepository: PlantRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly seedLotLookup: SeedLotLookup;
  private readonly cropSpatialService: CropSpatialService;
  private readonly handoverLog: HandoverLog;
  private readonly unitOfWork: UnitOfWork;
  private readonly eventBus: EventBus;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    bedRepository,
    plantRepository,
    plantInstanceRepository,
    seedLotLookup,
    cropSpatialService,
    handoverLog,
    unitOfWork,
    eventBus,
    clock
  }: HandOverPlantInstancesDependencies) {
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.plantRepository = plantRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.seedLotLookup = seedLotLookup;
    this.cropSpatialService = cropSpatialService;
    this.handoverLog = handoverLog;
    this.unitOfWork = unitOfWork;
    this.eventBus = eventBus;
    this.clock = clock;
  }

  async execute(
    { handedOverAt, items }: HandOverPlantInstancesInput,
    giver: UserSessionInfo
  ): Promise<PlantInstance[]> {
    const at = this.clock();
    const on = parseHandoverDay(handedOverAt, at);
    const targetIds = targetIdsOf(items);
    const { requested, receiverId, beds } = await this.openRequest(
      items,
      targetIds,
      giver
    );
    await this.assertCanBeGiven(requested, on);

    const lotVarietyOf = await loadLotVarieties(
      this.seedLotLookup,
      requested.map(({ crop }) => crop),
      giver.id
    );
    const passed = requested.map(({ crop, origin, target, position }) => ({
      crop,
      origin,
      target,
      arrived: crop.arriveIn(
        {
          on,
          receiverId,
          bedId: target.id,
          lotVariety: lotVarietyOf(crop),
          replanting: {
            bedType: target.bedType,
            position: position && new Coordinates(position.x, position.y)
          }
        },
        giver.username,
        at
      )
    }));
    const arrivedCrops = passed.map(({ arrived }) => arrived);
    const closedCrops = requested.map(({ crop }) =>
      closed(crop, on, giver.username, at)
    );

    await this.commit({
      giver,
      beds,
      targetIds,
      closedCrops,
      arrivedCrops,
      handover: {
        giverId: createUserId(giver.id),
        giverName: giver.username,
        receiverId,
        on,
        at,
        items: passed.map(({ crop, origin, target, arrived }) => ({
          scope: 'instance',
          from: toHandoverBed(origin),
          to: toHandoverBed(target),
          crop: {
            plantId: crop.plantId,
            leftAs: crop.id,
            arrivedAs: arrived.id
          }
        }))
      }
    });

    return arrivedCrops;
  }

  // The order of the checks is part of the contract.
  private async openRequest(
    items: HandOverPlantInstanceItemInput[],
    targetIds: readonly string[],
    giver: UserSessionInfo
  ): Promise<{
    requested: RequestedHandover[];
    receiverId: UserId;
    beds: Bed[];
  }> {
    const { openedCrops, cropsMap } = await openBatchCrops({
      items,
      userId: giver.id,
      gardenAccess: this.gardenAccess
    });
    const openedBeds = await this.openBeds(
      [...targetIds, ...openedCrops.map(({ record }) => record.bedId)],
      giver.id
    );
    const targets = targetIds.map((id) => this.bedFrom(openedBeds, id));
    openedCrops.forEach(ensureOwner);
    ensureOthersPlace(targets, giver.id);
    assertBatchVersions(items, cropsMap);

    return {
      receiverId: createUserId(ensureSameOwner(targets)),
      beds: [...openedBeds.values()].map(({ record }) => record),
      requested: items.map((item, index) =>
        this.requestedHandover(item, index, { cropsMap, openedBeds })
      )
    };
  }

  private requestedHandover(
    { id, bedId, position }: HandOverPlantInstanceItemInput,
    index: number,
    {
      cropsMap,
      openedBeds
    }: {
      cropsMap: ReadonlyMap<PlantInstanceId, PlantInstance>;
      openedBeds: OpenedBeds;
    }
  ): RequestedHandover {
    const crop = ensureFound(
      cropsMap.get(createPlantInstanceId(id)) ?? null,
      'PlantInstance',
      id
    );

    return {
      index,
      crop,
      origin: this.bedFrom(openedBeds, crop.bedId).record,
      target: this.bedFrom(openedBeds, bedId).record,
      position
    };
  }

  private async assertCanBeGiven(
    requested: readonly RequestedHandover[],
    on: CalendarDate
  ): Promise<void> {
    for (const { crop } of requested) {
      crop.assertCanBeHandedOver();
    }
    for (const { crop, index } of requested) {
      atBatchItem(index, () => {
        crop.assertInCurrentBedOn(on, HANDOVER_DAY_FIELD);
      });
    }
    await checkArrivals(
      requested.map(({ index, crop, target, position }) => ({
        index,
        id: crop.id,
        plantId: crop.plantId,
        target,
        position
      })),
      new Set(),
      {
        plantRepository: this.plantRepository,
        plantInstanceRepository: this.plantInstanceRepository,
        cropSpatialService: this.cropSpatialService
      }
    );
  }

  private async openBeds(
    ids: readonly string[],
    userId: string
  ): Promise<OpenedBeds> {
    const bedIds = [...new Set(ids)];
    const opened = await this.gardenAccess.openBeds(bedIds, userId);
    const byId = new Map<string, Opened<Bed>>(
      opened.map((bed) => [bed.record.id, bed])
    );
    for (const id of bedIds) {
      this.bedFrom(byId, id);
    }

    return byId;
  }

  private bedFrom(beds: OpenedBeds, id: string): Opened<Bed> {
    return ensureFound(beds.get(id) ?? null, 'Bed', id);
  }

  private async commit({
    giver,
    beds,
    targetIds,
    closedCrops,
    arrivedCrops,
    handover
  }: CommittedHandover): Promise<void> {
    await this.unitOfWork.run(async () => {
      // Only the access is read again. The versions are the ones of the beds
      // that were checked, so that a change since then is not lost.
      await this.openBeds(targetIds, giver.id);
      // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      for (const bed of beds) {
        await this.bedRepository.conditionalIncrementVersion(
          bed.id,
          bed.version
        );
      }
      for (const { current, closed: updated } of closedCrops) {
        await this.plantInstanceRepository.updateWithDiff(current, updated);
      }
      await this.plantInstanceRepository.saveMany(arrivedCrops);
      await this.handoverLog.record(handover);
      await this.eventBus.publish(closedCrops.flatMap(({ events }) => events));
    });
  }
}
