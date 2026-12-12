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
import type { PlantInstanceRepository } from '../../domain/repositories/interfaces/PlantInstanceRepository.js';

export type RemoveCropsOnBedDeletedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  plantInstanceRepository: PlantInstanceRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
};

type BedCropCascade = {
  bedId: string;
  ownerId: string;
  deletedBy: string;
  removedAt: Date;
};

export class RemoveCropsOnBedDeletedConsumer extends IdempotentDomainEventConsumer<BedCropCascade> {
  public readonly name = 'bed-deleted-crop-cascade';
  public readonly eventNames: ReadonlySet<string> = new Set([
    BedDeleted.EVENT_NAME
  ]);

  private readonly plantInstanceRepository: PlantInstanceRepository;

  constructor({
    processedEventsRepository,
    plantInstanceRepository,
    unitOfWork,
    logger
  }: RemoveCropsOnBedDeletedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.plantInstanceRepository = plantInstanceRepository;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): BedCropCascade {
    const { ownerId, deletedBy } = parseEventPayload(
      bedDeletedPayloadSchema,
      envelope
    );

    return {
      bedId: envelope.aggregateId,
      ownerId,
      deletedBy,
      removedAt: new Date(envelope.occurredAt)
    };
  }

  protected async apply(cascade: BedCropCascade): Promise<AppliedLogContext> {
    const removedCrops =
      await this.plantInstanceRepository.markAllInBedAsRemoved(
        cascade.bedId,
        cascade.ownerId,
        cascade.removedAt,
        cascade.deletedBy
      );

    return { removedCrops };
  }
}
