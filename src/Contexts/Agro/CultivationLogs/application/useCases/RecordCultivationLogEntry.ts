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

    const { bedId, bedName, locationId, cropsSnapshot } =
      await this.resolveTargetEntities(reported, userId);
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

  private async resolveTargetEntities(
    reported: ReportedWork,
    userId: UserId
  ): Promise<{
    bedId: BedId;
    bedName: string | null;
    locationId: string | null;
    cropsSnapshot: Array<{ plantInstanceId: string; plantId: string }>;
  }> {
    const { state } = reported.target;

    if (state.scope === 'bed') {
      const bed = ensureFound(
        await this.bedRepository.findOwnedActiveById(state.bedId, userId),
        'Bed',
        state.bedId
      );

      return {
        bedId: bed.id,
        bedName: bed.name.value,
        locationId: bed.locationId ?? null,
        cropsSnapshot: []
      };
    }

    const crop = ensureFound(
      await this.plantInstanceRepository.findOwnedById(
        state.plantInstanceId,
        userId
      ),
      'PlantInstance',
      state.plantInstanceId
    );

    const bedId = reported.bedIn(crop);
    const bed = await this.bedRepository.findOwnedActiveById(bedId, userId);

    return {
      bedId,
      bedName: bed?.name.value ?? null,
      locationId: bed?.locationId ?? null,
      cropsSnapshot: [
        {
          plantInstanceId: crop.id,
          plantId: crop.plantId
        }
      ]
    };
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
