import { createUserId, type UserId } from '../../../../Auth/domain/UserId.js';
import type { EventBus } from '../../../../shared/application/eventBus/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { ensureFound } from '../../../../shared/application/utils/ensureFound.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { AnomalyCategory } from '../../../Anomalies/domain/entities/types/AnomalyCategory.js';
import type { AnomalyRepository } from '../../../Anomalies/domain/repositories/interfaces/AnomalyRepository.js';
import type { BedId } from '../../../Beds/domain/BedId.js';
import type { BedRepository } from '../../../Beds/domain/repositories/interfaces/BedRepository.js';
import type { GardenInputRepository } from '../../../GardenInputs/domain/repositories/interfaces/GardenInputRepository.js';
import type { LocationRepository } from '../../../Locations/domain/repositories/interfaces/LocationRepository.js';
import type { PlantInstanceId } from '../../../PlantInstances/domain/PlantInstanceId.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { PlantId } from '../../../Plants/domain/PlantId.js';
import type { PlantRepository } from '../../../Plants/domain/repositories/interfaces/PlantRepository.js';
import { createCultivationLogEntryId } from '../../domain/CultivationLogEntryId.js';
import { CultivationLogEntry } from '../../domain/entities/CultivationLogEntry.js';
import type { CultivationLogEntryRepository } from '../../domain/repositories/interfaces/CultivationLogEntryRepository.js';
import { ReportedWork } from '../../domain/value-objects/ReportedWork.js';
import type { RecordCultivationLogEntryInput } from './interfaces/RecordCultivationLogEntryInput.js';

export type RecordCultivationLogEntryDependencies = {
  cultivationLogEntryRepository: CultivationLogEntryRepository;
  bedRepository: BedRepository;
  locationRepository: LocationRepository;
  plantInstanceRepository: PlantInstanceRepository;
  plantRepository: PlantRepository;
  gardenInputRepository: GardenInputRepository;
  anomalyRepository: AnomalyRepository;
  eventBus: EventBus;
  unitOfWork: UnitOfWork;
  clock: () => Date;
};

export class RecordCultivationLogEntry {
  private readonly cultivationLogEntryRepository: CultivationLogEntryRepository;
  private readonly bedRepository: BedRepository;
  private readonly locationRepository: LocationRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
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
    plantInstanceRepository,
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
    this.plantInstanceRepository = plantInstanceRepository;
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

    const {
      bedId,
      bedName,
      locationId,
      locationName,
      originBedName,
      cropsSnapshot
    } = await this.resolveTargetEntities(reported, userId);
    await this.assertPlantIsActive(reported.plantId);
    await this.assertGardenInputIsActive(reported.work.gardenInputSlug);
    const anomalyCategory = await this.categoryOf(reported.work.anomalySlug);

    const entry = CultivationLogEntry.record({
      id,
      userId,
      bedId,
      reported,
      anomalyCategory,
      recordedAt,
      bedName,
      locationId,
      locationName,
      originBedName,
      cropsSnapshot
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

  private async resolveLocationName(
    locationId: string | null | undefined,
    userId: UserId
  ): Promise<string | null> {
    if (!locationId) return null;
    const [location] = await this.locationRepository.findOwnedByIds(
      [locationId],
      userId
    );
    return location?.name ?? null;
  }

  private async resolveOriginBedName(
    fromBedId: BedId | undefined,
    userId: UserId
  ): Promise<string | null> {
    if (!fromBedId) return null;
    const [originBed] = await this.bedRepository.findOwnedByIds(
      [fromBedId],
      userId
    );
    return originBed?.name.value ?? null;
  }

  private async resolveBedScopeTarget(bedId: BedId, userId: UserId) {
    const bed = ensureFound(
      await this.bedRepository.findOwnedActiveById(bedId, userId),
      'Bed',
      bedId
    );
    const locationName = await this.resolveLocationName(bed.locationId, userId);

    return {
      bedId: bed.id,
      bedName: bed.name.value,
      locationId: bed.locationId ?? null,
      locationName,
      originBedName: null,
      cropsSnapshot: []
    };
  }

  private async resolveCropScopeTarget(
    reported: ReportedWork,
    plantInstanceId: PlantInstanceId,
    userId: UserId
  ) {
    const crop = ensureFound(
      await this.plantInstanceRepository.findOwnedById(plantInstanceId, userId),
      'PlantInstance',
      plantInstanceId
    );

    const bedId = reported.bedIn(crop);
    const [bed] = await this.bedRepository.findOwnedByIds([bedId], userId);
    const locationName = await this.resolveLocationName(
      bed?.locationId,
      userId
    );
    const originBedName = await this.resolveOriginBedName(
      reported.work.bedChange?.fromBedId,
      userId
    );

    return {
      bedId,
      bedName: bed?.name.value ?? null,
      locationId: bed?.locationId ?? null,
      locationName,
      originBedName,
      cropsSnapshot: [
        {
          plantInstanceId: crop.id,
          plantId: crop.plantId
        }
      ]
    };
  }

  private async resolveTargetEntities(
    reported: ReportedWork,
    userId: UserId
  ): Promise<{
    bedId: BedId;
    bedName: string | null;
    locationId: string | null;
    locationName: string | null;
    originBedName: string | null;
    cropsSnapshot: Array<{ plantInstanceId: string; plantId: string }>;
  }> {
    const { state } = reported.target;

    return state.scope === 'bed'
      ? this.resolveBedScopeTarget(state.bedId, userId)
      : this.resolveCropScopeTarget(reported, state.plantInstanceId, userId);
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
