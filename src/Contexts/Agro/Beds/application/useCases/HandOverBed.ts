import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { UserSessionInfo } from '../../../../Auth/application/index.js';
import { createUserId } from '../../../../Auth/domain/UserId.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureVersion } from '../../../../shared/application/utils/ensureVersion.js';
import {
  DomainConcurrentModificationException,
  DomainStaleVersionException,
  InvalidArgumentException
} from '../../../../shared/domain/errors/index.js';
import type { DomainEvent } from '../../../../shared/domain/events/index.js';
import type { Location } from '../../../Locations/domain/entities/Location.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import {
  ensureOthersPlace,
  ensureOwner
} from '../../../LocationSharing/application/services/accessGuards.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type {
  Handover,
  HandoverLog
} from '../../../PlantInstances/application/interfaces/HandoverLog.js';
import type { SeedLotLookup } from '../../../PlantInstances/application/queries/SeedLotLookup.js';
import { loadLotVarieties } from '../../../PlantInstances/application/services/lotVarieties.js';
import { toHandoverBed } from '../../../PlantInstances/application/services/toHandoverBed.js';
import type { PlantInstance } from '../../../PlantInstances/domain/entities/PlantInstance.js';
import {
  CropEndReason,
  CropGrowthStatus,
  type PlantInstancePrimitives
} from '../../../PlantInstances/domain/entities/types/index.js';
import {
  HANDOVER_DAY_FIELD,
  parseHandoverDay
} from '../../../PlantInstances/domain/handoverDay.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Bed } from '../../domain/entities/Bed.js';
import type { BedPrimitives } from '../../domain/entities/types/BedPrimitives.js';
import type { BedRepository } from '../../domain/repositories/interfaces/BedRepository.js';
import { bedDomainMapper } from '../../mappers/bedDomainMapper.js';
import { attachCropsToBed, type BedWithCrops } from './attachCrops.js';
import { toBedGeographicSnapshot } from './toBedGeographicSnapshot.js';

export type HandOverBedInput = {
  id: string;
  locationId: string;
  handedOverAt: string;
};

export type HandOverBedDependencies = {
  gardenAccess: GardenAccess;
  bedRepository: BedRepository;
  locationRepository: LocationRepository;
  plantInstanceRepository: PlantInstanceRepository;
  seedLotLookup: SeedLotLookup;
  handoverLog: HandoverLog;
  unitOfWork: UnitOfWork;
  eventBus: EventBus;
  clock: () => Date;
};

type Change<TPrimitives> = {
  readonly current: TPrimitives;
  readonly updated: TPrimitives;
};

type PassedCrop = {
  readonly given: PlantInstance;
  readonly arrived: PlantInstance;
};

type CommittedHandover = {
  readonly giverId: string;
  readonly destinationId: string;
  readonly raisedLocations: readonly Location[];
  readonly closedBed: Change<BedPrimitives>;
  readonly closedCrops: readonly Change<PlantInstancePrimitives>[];
  readonly arrivedBed: Bed;
  readonly arrivedCrops: PlantInstance[];
  readonly handover: Handover;
  readonly events: DomainEvent[];
};

const sowingOrderOf = ({ sownAt, id }: PlantInstance): string =>
  `${sownAt.toString()} ${id}`;

const bySowingDayAndId = (a: PlantInstance, b: PlantInstance): number =>
  sowingOrderOf(a).localeCompare(sowingOrderOf(b), 'en');

const assertInTheBedOn = (crop: PlantInstance, on: CalendarDate): void => {
  try {
    crop.assertInCurrentBedOn(on, HANDOVER_DAY_FIELD);
  } catch (error) {
    if (error instanceof InvalidArgumentException) {
      throw new InvalidArgumentException(error.message, {
        ...error.errors,
        cropId: crop.id
      });
    }

    throw error;
  }
};

const close = (
  crop: PlantInstance,
  on: CalendarDate,
  giverName: string,
  at: Date
): Change<PlantInstancePrimitives> => {
  const current = crop.toPrimitives();
  if (crop.isLiving()) {
    crop.handOver(on, giverName, at);
  } else {
    const reason =
      crop.growthStatus === CropGrowthStatus.HARVESTED
        ? CropEndReason.HARVESTED
        : CropEndReason.DEAD;
    crop.markAsRemoved({ reason, on }, giverName, at);
  }

  return { current, updated: crop.toPrimitives() };
};

export class HandOverBed {
  private readonly gardenAccess: GardenAccess;
  private readonly bedRepository: BedRepository;
  private readonly locationRepository: LocationRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly seedLotLookup: SeedLotLookup;
  private readonly handoverLog: HandoverLog;
  private readonly unitOfWork: UnitOfWork;
  private readonly eventBus: EventBus;
  private readonly clock: () => Date;

  constructor({
    gardenAccess,
    bedRepository,
    locationRepository,
    plantInstanceRepository,
    seedLotLookup,
    handoverLog,
    unitOfWork,
    eventBus,
    clock
  }: HandOverBedDependencies) {
    this.gardenAccess = gardenAccess;
    this.bedRepository = bedRepository;
    this.locationRepository = locationRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.seedLotLookup = seedLotLookup;
    this.handoverLog = handoverLog;
    this.unitOfWork = unitOfWork;
    this.eventBus = eventBus;
    this.clock = clock;
  }

  async execute(
    { id, locationId, handedOverAt }: HandOverBedInput,
    giver: UserSessionInfo,
    expectedVersions: readonly number[]
  ): Promise<BedWithCrops> {
    const at = this.clock();
    const on = parseHandoverDay(handedOverAt, at);
    const { bed, destination } = await this.openRequest(
      { id, locationId },
      giver,
      expectedVersions
    );
    const receiverId = createUserId(destination.userId);
    const arrivedBed = bed.handOverTo(
      {
        receiverId,
        locationId: destination.id,
        geo: toBedGeographicSnapshot(destination)
      },
      giver.username,
      at
    );
    const origin = await this.activeLocationOf(bed);
    const crops = await this.cropsStandingIn(bed, on);
    const passed = await this.passedCrops(crops, arrivedBed, { on, giver, at });
    const closedCrops = crops.map((crop) =>
      close(crop, on, giver.username, at)
    );
    const currentBed = bedDomainMapper.toPrimitives(bed);
    bed.markAsDeleted(giver.username, at);

    await this.commit({
      giverId: giver.id,
      destinationId: destination.id,
      raisedLocations: origin === null ? [destination] : [destination, origin],
      closedBed: {
        current: currentBed,
        updated: bedDomainMapper.toPrimitives(bed)
      },
      closedCrops,
      arrivedBed,
      arrivedCrops: passed.map(({ arrived }) => arrived),
      handover: {
        giverId: createUserId(giver.id),
        giverName: giver.username,
        receiverId,
        on,
        at,
        items: [
          {
            scope: 'bed',
            from: toHandoverBed(bed),
            to: toHandoverBed(arrivedBed),
            crops: passed.map(({ given, arrived }) => ({
              plantId: given.plantId,
              leftAs: given.id,
              arrivedAs: arrived.id
            }))
          }
        ]
      },
      // Pulled before the unit of work because it may retry its callback.
      events: [
        ...crops.flatMap((crop) => crop.pullDomainEvents()),
        ...bed.pullDomainEvents()
      ]
    });

    return attachCropsToBed(
      this.plantInstanceRepository,
      arrivedBed,
      receiverId,
      { embedCrops: false }
    );
  }

  // The order of the checks is part of the contract.
  private async openRequest(
    { id, locationId }: { id: string; locationId: string },
    giver: UserSessionInfo,
    expectedVersions: readonly number[]
  ): Promise<{ bed: Bed; destination: Location }> {
    const openedBed = await this.gardenAccess.openBed(id, giver.id);
    const destination = await this.gardenAccess.openLocation(
      locationId,
      giver.id
    );
    ensureOwner(openedBed);
    ensureOthersPlace([destination], giver.id);
    ensureVersion(openedBed.record.version, expectedVersions, 'Bed', id);

    return { bed: openedBed.record, destination: destination.record };
  }

  /** `null` also when it was deleted and its beds have not followed yet. */
  private async activeLocationOf({
    locationId,
    userId
  }: Bed): Promise<Location | null> {
    return locationId === null
      ? null
      : this.locationRepository.findOwnedActiveById(locationId, userId);
  }

  private async cropsStandingIn(
    { id, userId }: Bed,
    on: CalendarDate
  ): Promise<PlantInstance[]> {
    const crops = (
      await this.plantInstanceRepository.findActiveByBedId(id, userId)
    ).toSorted(bySowingDayAndId);
    for (const crop of crops) {
      assertInTheBedOn(crop, on);
    }

    return crops;
  }

  private async passedCrops(
    crops: readonly PlantInstance[],
    { id: bedId, userId: receiverId }: Bed,
    { on, giver, at }: { on: CalendarDate; giver: UserSessionInfo; at: Date }
  ): Promise<PassedCrop[]> {
    const living = crops.filter((crop) => crop.isLiving());
    const lotVarietyOf = await loadLotVarieties(
      this.seedLotLookup,
      living,
      giver.id
    );

    return living.map((given) => ({
      given,
      arrived: given.arriveIn(
        { on, receiverId, bedId, lotVariety: lotVarietyOf(given) },
        giver.username,
        at
      )
    }));
  }

  private async commit({
    giverId,
    destinationId,
    raisedLocations,
    closedBed,
    closedCrops,
    arrivedBed,
    arrivedCrops,
    handover,
    events
  }: CommittedHandover): Promise<void> {
    await this.unitOfWork.run(async () => {
      // Only the access is read again. The versions are the ones of the places
      // that were checked, so that a change since then is not lost.
      await this.gardenAccess.openLocation(destinationId, giverId);
      // Before the crops: placing one in the bed meanwhile raises its version.
      await this.closeBed(closedBed);
      // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
      for (const { current, updated } of closedCrops) {
        await this.plantInstanceRepository.updateWithDiff(current, updated);
      }
      for (const { id, version } of raisedLocations) {
        await this.locationRepository.conditionalIncrementVersion(id, version);
      }
      await this.bedRepository.save(arrivedBed);
      await this.plantInstanceRepository.saveMany(arrivedCrops);
      await this.handoverLog.record(handover);
      await this.eventBus.publish(events);
    });
  }

  /** The version sent was the current one, so a stale write is a later change. */
  private async closeBed({
    current,
    updated
  }: Change<BedPrimitives>): Promise<void> {
    try {
      await this.bedRepository.updateWithDiff(current, updated);
    } catch (error) {
      if (error instanceof DomainStaleVersionException) {
        throw new DomainConcurrentModificationException(undefined, {
          conflictType: 'concurrentModification',
          bedId: current.id
        });
      }

      throw error;
    }
  }
}
