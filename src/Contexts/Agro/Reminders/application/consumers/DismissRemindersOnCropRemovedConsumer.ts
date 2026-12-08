import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type {
  KafkaDomainEventEnvelope,
  ProcessedEventsRepository
} from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import {
  PlantInstanceRemoved,
  plantInstanceRemovedPayloadSchema
} from '../../../PlantInstances/domain/events/index.js';
import type { Reminder } from '../../domain/entities/Reminder.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';

export type DismissRemindersOnCropRemovedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  reminderRepository: ReminderRepository;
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
  private readonly clock: () => Date;

  constructor({
    processedEventsRepository,
    reminderRepository,
    unitOfWork,
    logger,
    clock
  }: DismissRemindersOnCropRemovedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.reminderRepository = reminderRepository;
    this.clock = clock;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): RemovedCrop {
    const parsed = plantInstanceRemovedPayloadSchema.safeParse(
      envelope.payload
    );
    if (!parsed.success) {
      throw new InvalidArgumentException(
        `Malformed ${PlantInstanceRemoved.EVENT_NAME} payload for event ${envelope.eventId}`,
        Object.fromEntries(
          parsed.error.issues.map((issue) => [
            issue.path.map(String).join('.'),
            issue.message
          ])
        )
      );
    }

    return {
      ownerId: parsed.data.ownerId,
      plantInstanceId: envelope.aggregateId
    };
  }

  protected async apply(crop: RemovedCrop): Promise<AppliedLogContext> {
    const pending = await this.reminderRepository.findPendingForCrop(
      crop.ownerId,
      crop.plantInstanceId
    );
    const at = this.clock();

    // NOSONAR: MongoDB client sessions cannot execute concurrent operations within a transaction
    for (const reminder of pending) {
      await this.dismiss(reminder, at);
    }

    return { dismissedReminders: pending.length };
  }

  private async dismiss(reminder: Reminder, at: Date): Promise<void> {
    const current = reminder.toPrimitives();
    reminder.dismissBySystem('instanceRemoved', at);

    await this.reminderRepository.updateWithDiff(
      current,
      reminder.toPrimitives()
    );
  }
}
