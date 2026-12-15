import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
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

type PlantLikesInput = {
  plantId: string;
};

export class PlantLikesCounterConsumer extends IdempotentDomainEventConsumer<PlantLikesInput> {
  public readonly name = 'plant-likes-counter';
  public readonly eventNames: ReadonlySet<string> = new Set([
    'plant.liked',
    'plant.unliked'
  ]);

  private readonly plantLikesCounterRepository: PlantLikesCounterRepository;
  private readonly plantRepository: PlantRepository;

  constructor({
    processedEventsRepository,
    plantLikesCounterRepository,
    plantRepository,
    unitOfWork,
    logger
  }: PlantLikesCounterConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.plantLikesCounterRepository = plantLikesCounterRepository;
    this.plantRepository = plantRepository;
  }

  protected interpret({
    payload,
    aggregateId
  }: KafkaDomainEventEnvelope): PlantLikesInput {
    return { plantId: payload.plantId ?? aggregateId };
  }

  protected async apply(
    { plantId }: PlantLikesInput,
    { eventId, eventName }: KafkaDomainEventEnvelope
  ): Promise<AppliedLogContext> {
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
      return {};
    }

    if (eventName === 'plant.liked') {
      await this.plantLikesCounterRepository.increment(plantId);
    } else if (eventName === 'plant.unliked') {
      await this.plantLikesCounterRepository.decrement(plantId);
    }

    return {};
  }
}
