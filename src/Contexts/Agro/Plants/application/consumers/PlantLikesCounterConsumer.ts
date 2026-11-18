import {
  type DomainEventConsumer,
  isDuplicateClaimError
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type {
  KafkaDomainEventEnvelope,
  ProcessedEventsRepository
} from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import type { PlantLikesCounterRepository } from '../../domain/repositories/interfaces/PlantLikesCounterRepository.js';
import type { PlantRepository } from '../../domain/repositories/interfaces/PlantRepository.js';

export type PlantLikesCounterConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  plantLikesCounterRepository: PlantLikesCounterRepository;
  plantRepository: PlantRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
};

export class PlantLikesCounterConsumer implements DomainEventConsumer {
  public readonly name = 'plant-likes-counter';
  public readonly eventNames: ReadonlySet<string> = new Set([
    'plant.liked',
    'plant.unliked'
  ]);

  private readonly processedEventsRepository: ProcessedEventsRepository;
  private readonly plantLikesCounterRepository: PlantLikesCounterRepository;
  private readonly plantRepository: PlantRepository;
  private readonly unitOfWork: UnitOfWork;
  private readonly logger: AppLogger;

  constructor({
    processedEventsRepository,
    plantLikesCounterRepository,
    plantRepository,
    unitOfWork,
    logger
  }: PlantLikesCounterConsumerDependencies) {
    this.processedEventsRepository = processedEventsRepository;
    this.plantLikesCounterRepository = plantLikesCounterRepository;
    this.plantRepository = plantRepository;
    this.unitOfWork = unitOfWork;
    this.logger = logger;
  }

  public async handle(envelope: KafkaDomainEventEnvelope): Promise<void> {
    const { eventId, eventName, aggregateId, payload } = envelope;

    if (!this.eventNames.has(eventName)) {
      this.logger.debug('Domain event ignored by consumer', {
        eventId,
        eventName
      });
      return;
    }

    const alreadyProcessed = await this.processedEventsRepository.has(
      this.name,
      eventId
    );
    if (alreadyProcessed) {
      this.logger.info('Duplicate domain event skipped', {
        eventId,
        eventName,
        aggregateId
      });
      return;
    }

    const plantId = payload.plantId ?? aggregateId;

    try {
      await this.unitOfWork.run(async () => {
        // Stamped at processing time, never earlier than the broker's copy
        // of the event, so the claim's TTL outlasts the topic retention.
        await this.processedEventsRepository.claim(this.name, eventId);

        const plantExists = await this.plantRepository.exists(plantId);
        if (!plantExists) {
          this.logger.info(
            'Domain event target plant not found; acknowledged without counter update',
            {
              eventId,
              eventName,
              plantId
            }
          );
          return;
        }

        if (eventName === 'plant.liked') {
          await this.plantLikesCounterRepository.increment(plantId);
        } else if (eventName === 'plant.unliked') {
          await this.plantLikesCounterRepository.decrement(plantId);
        }
      });

      this.logger.info('Domain event applied', {
        eventId,
        eventName,
        aggregateId
      });
    } catch (error: unknown) {
      if (isDuplicateClaimError(error)) {
        this.logger.info('Duplicate domain event skipped', {
          eventId,
          eventName,
          aggregateId
        });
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
}
