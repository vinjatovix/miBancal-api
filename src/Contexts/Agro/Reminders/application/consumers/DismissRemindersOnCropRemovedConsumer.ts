import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type {
  KafkaDomainEventEnvelope,
  ProcessedEventsRepository
} from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import {
  PlantInstanceRemoved,
  plantInstanceRemovedPayloadSchema
} from '../../../PlantInstances/domain/events/index.js';
import type { ReminderRepository } from '../../domain/repositories/interfaces/ReminderRepository.js';
import { releaseCropsBySystem } from './releaseCropsBySystem.js';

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

    const released = await releaseCropsBySystem(
      pending,
      [crop.plantInstanceId],
      'instanceRemoved',
      this.clock(),
      this.reminderRepository
    );

    return {
      dismissedReminders: released.dismissed,
      shrunkReminders: released.shrunk
    };
  }
}
