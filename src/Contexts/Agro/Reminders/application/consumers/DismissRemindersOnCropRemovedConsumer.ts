import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import { plantInstanceRemovedPayloadSchema } from '../../../PlantInstances/application/events/index.js';
import { PlantInstanceRemoved } from '../../../PlantInstances/domain/events/index.js';
import type { PlantInstanceRepository } from '../../../PlantInstances/domain/repositories/interfaces/PlantInstanceRepository.js';
import type {
  CropReleaseOutcome,
  StoredCrop
} from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import type { CropReleaseCounts } from './releaseCropsBySystem.js';
import { writeRetryable } from './writeRetryable.js';

export type DismissRemindersOnCropRemovedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  reminderRepository: ReminderRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
  clock: () => Date;
};

type RemovedCrop = {
  ownerId: string;
  plantInstanceId: string;
};

export class DismissRemindersOnCropRemovedConsumer extends IdempotentDomainEventConsumer<RemovedCrop> {
  public readonly name = 'crop-removed-reminder-dismissal';
  public readonly eventNames: ReadonlySet<string> = new Set([
    PlantInstanceRemoved.EVENT_NAME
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
  }: DismissRemindersOnCropRemovedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.reminderRepository = reminderRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.clock = clock;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): RemovedCrop {
    const { ownerId } = parseEventPayload(
      plantInstanceRemovedPayloadSchema,
      envelope
    );

    return { ownerId, plantInstanceId: envelope.aggregateId };
  }

  protected async apply(crop: RemovedCrop): Promise<AppliedLogContext> {
    const pending = await this.reminderRepository.findPendingForCrops(
      crop.ownerId,
      [crop.plantInstanceId]
    );

    const counts: CropReleaseCounts = { dismissed: 0, shrunk: 0 };
    const at = this.clock();

    const thinningCropIds = [
      ...new Set(
        pending
          .filter((r) => r.type === 'thinning')
          .flatMap((r) => r.target.plantInstanceIds ?? [])
      )
    ];
    const storedCropsById = new Map(
      (thinningCropIds.length > 0
        ? await this.plantInstanceRepository.findOwnedByIds(
            thinningCropIds,
            crop.ownerId
          )
        : []
      ).map((c) => [
        c.id,
        { id: c.id, removedAt: c.removedAt, endReason: c.endReason }
      ])
    );

    for (const reminder of pending) {
      const before = reminder.toPrimitives();
      let outcome: CropReleaseOutcome;

      if (reminder.type === 'thinning') {
        const cropIds = reminder.target.plantInstanceIds ?? [];
        const storedCrops: StoredCrop[] = cropIds.flatMap((id) => {
          const stored = storedCropsById.get(id);
          return stored !== undefined ? [stored] : [];
        });
        outcome = reminder.settleCrops(storedCrops, at);
      } else {
        outcome = reminder.releaseCrops(
          [crop.plantInstanceId],
          'instanceRemoved',
          at
        );
      }

      if (outcome === 'untouched') continue;

      const after = reminder.toPrimitives();
      const written = await writeRetryable(
        this.reminderRepository,
        before,
        after
      );
      reminder.syncVersion(written);
      counts[outcome] += 1;
    }

    return {
      dismissedReminders: counts.dismissed,
      shrunkReminders: counts.shrunk
    };
  }
}
