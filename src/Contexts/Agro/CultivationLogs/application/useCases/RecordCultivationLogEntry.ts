import type { Nullable } from '../../../../../shared/domain/types/Nullable.js';
import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { AnomalyCategory } from '../../../Anomalies/domain/entities/types/AnomalyCategory.js';
import type { AnomalyRepository } from '../../../Anomalies/domain/repositories/interfaces/AnomalyRepository.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { Bed } from '../../../Beds/domain/entities/Bed.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenInputRepository } from '../../../GardenInputs/domain/repositories/interfaces/GardenInputRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { GardenAccess } from '../../../LocationSharing/application/services/GardenAccess.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import { createCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import {
  CultivationLogEntry,
  type RecordedWork
} from '../../domain/entities/CultivationLogEntry.js';
import type { CropSnapshot } from '../../domain/entities/types/index.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import type { LogTargetState } from '../../domain/value-objects/LogTarget.js';
import { ReportedWork } from '../../domain/value-objects/ReportedWork.js';
import type { RecordCultivationLogEntryInput } from './interfaces/RecordCultivationLogEntryInput.js';

export type RecordCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  bedRepository: BedRepository;
  locationRepository: LocationRepository;
  gardenAccess: GardenAccess;
  plantRepository: PlantRepository;
  gardenInputRepository: GardenInputRepository;
  anomalyRepository: AnomalyRepository;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

type WorkPlace = {
  readonly ownerId: UserId;
  readonly bedId: BedId;
  /** `null` for work on a crop whose bed is no longer stored. */
  readonly bed: Nullable<Bed>;
  readonly cropsSnapshot: readonly CropSnapshot[];
};

type CropSetState = Extract<LogTargetState, { scope: 'crops' }>;

type OriginLocation = Pick<
  RecordedWork,
  'originLocationId' | 'originLocationName'
>;

type Surroundings = OriginLocation &
  Pick<
    RecordedWork,
    'bedName' | 'locationId' | 'locationName' | 'originBedName'
  >;

type LocationNames = (id: string | null) => string | undefined;

const originLocationOf = (
  origin: Nullable<Bed>,
  nameOfLocation: LocationNames
): OriginLocation => {
  const locationId = origin?.locationId ?? null;
  if (locationId === null) return {};
  const name = nameOfLocation(locationId);

  return {
    originLocationId: locationId,
    ...(name !== undefined && { originLocationName: name })
  };
};

export class RecordCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly bedRepository: BedRepository;
  private readonly locationRepository: LocationRepository;
  private readonly gardenAccess: GardenAccess;
  private readonly plantRepository: PlantRepository;
  private readonly gardenInputRepository: GardenInputRepository;
  private readonly anomalyRepository: AnomalyRepository;
  private readonly eventBus: EventBus;
  private readonly unitOfWork: UnitOfWork;
  private readonly clock: () => Date;

  constructor({
    cultivationLogEntryRepository,
    bedRepository,
    locationRepository,
    gardenAccess,
    plantRepository,
    gardenInputRepository,
    anomalyRepository,
    eventBus,
    unitOfWork,
    clock
  }: RecordCultivationLogEntryDependencies) {
    this.cultivationLogEntryRepository = cultivationLogEntryRepository;
    this.bedRepository = bedRepository;
    this.locationRepository = locationRepository;
    this.gardenAccess = gardenAccess;
    this.plantRepository = plantRepository;
    this.gardenInputRepository = gardenInputRepository;
    this.anomalyRepository = anomalyRepository;
    this.eventBus = eventBus;
    this.unitOfWork = unitOfWork;
    this.clock = clock;
  }

  async execute(
    input: RecordCultivationLogEntryInput
  ): Promise<CultivationLogEntry> {
    const recordedAt = this.clock();
    const id = createCultivationLogEntryId(input.id);
    const userId = createUserId(input.userId);
    const reported = ReportedWork.create(input, recordedAt);

    const place = await this.placeOf(reported, userId);
    const surroundings = await this.surroundingsOf(
      place,
      reported.work.bedChange?.fromBedId
    );
    await this.assertPlantIsActive(reported.plantId);
    await this.assertGardenInputIsActive(reported.work.gardenInputSlug);
    const anomalyCategory = await this.categoryOf(reported.work.anomalySlug);

    const entry = CultivationLogEntry.record({
      id,
      userId: place.ownerId,
      recordedBy: input.recordedBy,
      bedId: place.bedId,
      reported,
      anomalyCategory,
      recordedAt,
      cropsSnapshot: place.cropsSnapshot,
      ...surroundings
    });
    await this.storeAndAnnounce(entry);

    return entry;
  }

  private async storeAndAnnounce(entry: CultivationLogEntry): Promise<void> {
    // Pulled before `run` because the unit of work may retry its callback; a
    // second attempt would drain an empty buffer and store the entry with no
    // event.
    const events = entry.pullDomainEvents();

    await this.unitOfWork.run(async () => {
      await this.cultivationLogEntryRepository.create(entry);
      await this.eventBus.publish(events);
    });
  }

  private placeOf(reported: ReportedWork, userId: UserId): Promise<WorkPlace> {
    const { state } = reported.target;

    switch (state.scope) {
      case 'bed':
        return this.wholeBed(state.bedId, userId);
      case 'instance':
        return this.bedOfCrop(reported, state.plantInstanceId, userId);
      case 'crops':
        return this.bedOfCrops(reported, state, userId);
    }
  }

  private async wholeBed(bedId: BedId, userId: UserId): Promise<WorkPlace> {
    const { record: bed, ownerId } = await this.gardenAccess.openBed(
      bedId,
      userId
    );

    return {
      ownerId: createUserId(ownerId),
      bedId: bed.id,
      bed,
      cropsSnapshot: []
    };
  }

  private async bedOfCrop(
    reported: ReportedWork,
    plantInstanceId: PlantInstanceId,
    userId: UserId
  ): Promise<WorkPlace> {
    const { bedChange } = reported.work;
    const { ownerId, crop, bedId, bed } =
      await this.gardenAccess.openWorkedCrop(
        {
          cropId: plantInstanceId,
          namedBedIds: bedChange
            ? [bedChange.fromBedId, bedChange.toBedId]
            : [],
          bedOf: (moved) => reported.bedIn(moved)
        },
        userId
      );

    return {
      ownerId: createUserId(ownerId),
      bedId,
      bed,
      cropsSnapshot: [{ plantInstanceId: crop.id, plantId: crop.plantId }]
    };
  }

  // The bed is not opened by itself: work done in a bed deleted since is valid,
  // and all the crops of a bed have its owner.
  private async bedOfCrops(
    reported: ReportedWork,
    { bedId, plantInstanceIds }: CropSetState,
    userId: UserId
  ): Promise<WorkPlace> {
    const crops = await this.gardenAccess.openWorkedCrops(
      plantInstanceIds,
      reported.date,
      userId
    );
    reported.assertDoneOn(crops, bedId);

    const { userId: ownerId } = ensureFound(crops[0] ?? null, 'Bed', bedId);
    const [bed] = await this.bedRepository.findOwnedByIds([bedId], ownerId);

    return {
      ownerId,
      bedId,
      bed: bed ?? null,
      cropsSnapshot: crops.map(({ id, plantId }) => ({
        plantInstanceId: id,
        plantId
      }))
    };
  }

  private async surroundingsOf(
    { ownerId, bed }: WorkPlace,
    originBedId: BedId | undefined
  ): Promise<Surroundings> {
    const origin = await this.originBedOf(originBedId, ownerId);
    const nameOfLocation = await this.locationNamesOf([bed, origin], ownerId);
    const locationId = bed?.locationId ?? null;

    return {
      bedName: bed?.name.value ?? null,
      locationId,
      locationName: nameOfLocation(locationId) ?? null,
      originBedName: origin?.name.value ?? null,
      ...originLocationOf(origin, nameOfLocation)
    };
  }

  private async originBedOf(
    originBedId: BedId | undefined,
    ownerId: UserId
  ): Promise<Nullable<Bed>> {
    if (originBedId === undefined) return null;
    const [origin] = await this.bedRepository.findOwnedByIds(
      [originBedId],
      ownerId
    );

    return origin ?? null;
  }

  private async locationNamesOf(
    beds: readonly Nullable<Bed>[],
    ownerId: UserId
  ): Promise<LocationNames> {
    const ids = new Set(beds.flatMap((bed) => bed?.locationId ?? []));
    const locations =
      ids.size === 0
        ? []
        : await this.locationRepository.findOwnedByIds([...ids], ownerId);

    return (id) => locations.find((location) => location.id === id)?.name;
  }

  private async assertPlantIsActive(
    plantId: PlantId | undefined
  ): Promise<void> {
    if (plantId === undefined) return;

    if ((await this.plantRepository.findActiveById(plantId)) === null) {
      throw new InvalidArgumentException('Plant does not exist', {
        plantId: 'must be an existing plant'
      });
    }
  }

  private async assertGardenInputIsActive(
    slug: string | undefined
  ): Promise<void> {
    if (slug === undefined) return;

    if ((await this.gardenInputRepository.findActiveBySlug(slug)) === null) {
      throw new InvalidArgumentException('Garden input does not exist', {
        'details.product.gardenInputSlug': 'must be an existing garden input'
      });
    }
  }

  private async categoryOf(
    slug: string | undefined
  ): Promise<AnomalyCategory | undefined> {
    if (slug === undefined) return undefined;

    const anomaly = await this.anomalyRepository.findActiveBySlug(slug);
    if (anomaly === null) {
      throw new InvalidArgumentException('Anomaly does not exist', {
        'details.anomalySlug': 'must be an existing anomaly'
      });
    }

    return anomaly.category;
  }
}
