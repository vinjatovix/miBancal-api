import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import { bedDeletedPayloadSchema } from '../../../Beds/application/events/index.js';
import { BedDeleted } from '../../../Beds/domain/events/index.js';
import { CropEndReason } from '../../../PlantInstances/domain/entities/types/index.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { dismissAllBySystem } from './dismissAllBySystem.js';
import { releaseCropsBySystem } from './releaseCropsBySystem.js';

export type DismissRemindersOnBedDeletedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  reminderRepository: ReminderRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
  clock: () => Date;
};

type DeletedBed = {
  ownerId: string;
  bedId: string;
  deletedAt: Date;
};

export class DismissRemindersOnBedDeletedConsumer extends IdempotentDomainEventConsumer<DeletedBed> {
  public readonly name = 'bed-deleted-reminder-dismissal';
  public readonly eventNames: ReadonlySet<string> = new Set([
    BedDeleted.EVENT_NAME
  ]);

  private readonly reminderRepository: ReminderRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly clock: () => Date;

  constructor({
    processedEventsRepository,
    reminderRepository,
    plantInstanceRepository,
    unitOfWork,
    logger,
    clock
  }: DismissRemindersOnBedDeletedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.reminderRepository = reminderRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.clock = clock;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): DeletedBed {
    const { ownerId } = parseEventPayload(bedDeletedPayloadSchema, envelope);

    return {
      ownerId,
      bedId: envelope.aggregateId,
      deletedAt: new Date(envelope.occurredAt)
    };
  }

  protected async apply(bed: DeletedBed): Promise<AppliedLogContext> {
    const bedReminders = await this.reminderRepository.findPendingForBed(
      bed.ownerId,
      bed.bedId
    );
    const retiredCrops =
      await this.plantInstanceRepository.findIdsRetiredWithBed(
        bed.bedId,
        bed.ownerId,
        bed.deletedAt
      );
    const cropReminders = await this.pendingForCrops(bed.ownerId, retiredCrops);

    const at = this.clock();
    const dismissedBedReminders = await dismissAllBySystem(
      bedReminders,
      'bedRemoved',
      at,
      this.reminderRepository
    );
    const released = await releaseCropsBySystem(
      cropReminders,
      retiredCrops,
      'bedRemoved',
      at,
      this.reminderRepository
    );

    const pendingWithCrops =
      await this.reminderRepository.findPendingWithCropsForBed(
        bed.ownerId,
        bed.bedId
      );
    const cropIdsToQuery = [
      ...new Set(
        pendingWithCrops.flatMap((r) => r.target.plantInstanceIds ?? [])
      )
    ];

    let dismissedKeptReminders = 0;
    if (cropIdsToQuery.length > 0) {
      const storedCrops = await this.plantInstanceRepository.findOwnedByIds(
        cropIdsToQuery,
        bed.ownerId
      );
      const cropsById = new Map(storedCrops.map((c) => [c.id, c]));

      const keptToDismiss: Reminder[] = [];
      for (const reminder of pendingWithCrops) {
        const cropIds = reminder.target.plantInstanceIds ?? [];
        if (cropIds.length === 0) continue;

        const crops = cropIds.map((id) => cropsById.get(id));
        const allRemovedBefore =
          crops.length === cropIds.length &&
          crops.every(
            (c) =>
              c !== undefined &&
              c.wasRemovedBefore(bed.deletedAt) &&
              c.endReason === CropEndReason.THINNED
          );

        if (allRemovedBefore) {
          keptToDismiss.push(reminder);
        }
      }

      dismissedKeptReminders = await dismissAllBySystem(
        keptToDismiss,
        'bedRemoved',
        at,
        this.reminderRepository
      );
    }

    return {
      dismissedReminders:
        dismissedBedReminders + released.dismissed + dismissedKeptReminders,
      shrunkReminders: released.shrunk,
      retiredCrops: retiredCrops.length
    };
  }

  private async pendingForCrops(
    ownerId: string,
    cropIds: string[]
  ): Promise<Reminder[]> {
    if (cropIds.length === 0) return [];

    return this.reminderRepository.findPendingForCrops(ownerId, cropIds);
  }
}
