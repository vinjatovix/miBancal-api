import {
  type DomainEventConsumer,
  isDuplicateClaimError
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type {
  KafkaDomainEventEnvelope,
  ProcessedEventsRepository
} from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import {
  BedDeleted,
  bedDeletedPayloadSchema
} from '../../../Beds/domain/events/index.js';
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

export class RemoveCropsOnBedDeletedConsumer implements DomainEventConsumer {
  public readonly name = 'bed-deleted-crop-cascade';
  public readonly eventNames: ReadonlySet<string> = new Set([
    BedDeleted.EVENT_NAME
  ]);

  private readonly processedEventsRepository: ProcessedEventsRepository;
  private readonly plantInstanceRepository: PlantInstanceRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly logger: AppLogger;

  constructor({
    processedEventsRepository,
    plantInstanceRepository,
    unitOfWork,
    logger
  }: RemoveCropsOnBedDeletedConsumerDependencies) {
    this.processedEventsRepository = processedEventsRepository;
    this.plantInstanceRepository = plantInstanceRepository;
    this.unitOfWork = unitOfWork;
    this.logger = logger;
  }

  public async handle(envelope: KafkaDomainEventEnvelope): Promise<void> {
    const { eventId, eventName, aggregateId } = envelope;

    if (!this.eventNames.has(eventName)) {
      this.logger.debug('Domain event ignored by consumer', {
        eventId,
        eventName
      });
      return;
    }

    if (await this.processedEventsRepository.has(this.name, eventId)) {
      this.logDuplicate(envelope);
      return;
    }

    const cascade = this.toCascade(envelope);

    try {
      const removedCrops = await this.unitOfWork.run(async () => {
        // Stamped at processing time, never earlier than the broker's copy
        // of the event, so the claim's TTL outlasts the topic retention.
        await this.processedEventsRepository.claim(this.name, eventId);
        return this.plantInstanceRepository.markAllInBedAsRemoved(
          cascade.bedId,
          cascade.ownerId,
          cascade.removedAt,
          cascade.deletedBy
        );
      });

      this.logger.info('Domain event applied', {
        eventId,
        eventName,
        aggregateId,
        removedCrops
      });
    } catch (error: unknown) {
      if (isDuplicateClaimError(error)) {
        this.logDuplicate(envelope);
        return;
      }

      this.logger.error('Domain event processing failed', error, {
        eventId,
        eventName,
        aggregateId
      });
      throw error;
    }
  }

  private toCascade(envelope: KafkaDomainEventEnvelope): BedCropCascade {
    const parsed = bedDeletedPayloadSchema.safeParse(envelope.payload);
    if (!parsed.success) {
      throw new InvalidArgumentException(
        `Malformed ${BedDeleted.EVENT_NAME} payload for event ${envelope.eventId}`,
        Object.fromEntries(
          parsed.error.issues.map((issue) => [
            issue.path.map(String).join('.'),
            issue.message
          ])
        )
      );
    }

    return {
      bedId: envelope.aggregateId,
      ownerId: parsed.data.ownerId,
      deletedBy: parsed.data.deletedBy,
      removedAt: new Date(envelope.occurredAt)
    };
  }

  private logDuplicate({
    eventId,
    eventName,
    aggregateId
  }: KafkaDomainEventEnvelope): void {
    this.logger.info('Duplicate domain event skipped', {
      eventId,
      eventName,
      aggregateId
    });
  }
}
