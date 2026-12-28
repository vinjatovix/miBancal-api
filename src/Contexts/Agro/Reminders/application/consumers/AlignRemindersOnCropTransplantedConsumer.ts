import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import { plantInstanceTransplantedPayloadSchema } from '../../../PlantInstances/application/events/index.js';
import { PlantInstanceTransplanted } from '../../../PlantInstances/domain/events/index.js';
import type { RemindersFollowCrops } from '../services/RemindersFollowCrops.js';

export type AlignRemindersOnCropTransplantedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  remindersFollowCrops: RemindersFollowCrops;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
  clock: () => Date;
};

type MovedCrop = {
  ownerId: string;
  cropId: string;
};

/**
 * The transplant already takes the reminders with it. This repairs the one that
 * someone planned or reopened in the same instant, which the move cannot see.
 */
export class AlignRemindersOnCropTransplantedConsumer extends IdempotentDomainEventConsumer<MovedCrop> {
  public readonly name = 'crop-transplanted-reminder-alignment';
  public readonly eventNames: ReadonlySet<string> = new Set([
    PlantInstanceTransplanted.EVENT_NAME
  ]);

  private readonly remindersFollowCrops: RemindersFollowCrops;
  private readonly clock: () => Date;

  constructor({
    processedEventsRepository,
    remindersFollowCrops,
    unitOfWork,
    logger,
    clock
  }: AlignRemindersOnCropTransplantedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.remindersFollowCrops = remindersFollowCrops;
    this.clock = clock;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): MovedCrop {
    const { ownerId } = parseEventPayload(
      plantInstanceTransplantedPayloadSchema,
      envelope
    );

    return { ownerId, cropId: envelope.aggregateId };
  }

  protected async apply(crop: MovedCrop): Promise<AppliedLogContext> {
    return {
      alignedReminders: await this.remindersFollowCrops.align({
        ...crop,
        at: this.clock()
      })
    };
  }
}
