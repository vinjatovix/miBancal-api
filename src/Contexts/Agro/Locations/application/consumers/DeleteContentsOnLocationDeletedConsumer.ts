import {
  type AppliedLogContext,
  IdempotentDomainEventConsumer,
  type KafkaDomainEventEnvelope,
  parseEventPayload
} from '../../../../shared/application/consumers/index.js';
import type { UnitOfWork } from '../../../../shared/application/interfaces/index.js';
import type { ProcessedEventsRepository } from '../../../../shared/domain/events/index.js';
import type { AppLogger } from '../../../../shared/plugins/index.js';
import { LocationDeleted } from '../../domain/events/index.js';
import { locationDeletedPayloadSchema } from '../events/index.js';
import type { DeletedLocation } from '../queries/index.js';
import type { LocationContentsCascade } from '../services/LocationContentsCascade.js';

export type DeleteContentsOnLocationDeletedConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  locationContentsCascade: LocationContentsCascade;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
};

export class DeleteContentsOnLocationDeletedConsumer extends IdempotentDomainEventConsumer<DeletedLocation> {
  public readonly name = 'location-deleted-contents-cascade';
  public readonly eventNames: ReadonlySet<string> = new Set([
    LocationDeleted.EVENT_NAME
  ]);

  private readonly locationContentsCascade: LocationContentsCascade;

  constructor({
    processedEventsRepository,
    locationContentsCascade,
    unitOfWork,
    logger
  }: DeleteContentsOnLocationDeletedConsumerDependencies) {
    super({ processedEventsRepository, unitOfWork, logger });
    this.locationContentsCascade = locationContentsCascade;
  }

  protected interpret(envelope: KafkaDomainEventEnvelope): DeletedLocation {
    const { ownerId, deletedBy } = parseEventPayload(
      locationDeletedPayloadSchema,
      envelope
    );

    return {
      id: envelope.aggregateId,
      ownerId,
      deletedBy,
      deletedAt: new Date(envelope.occurredAt)
    };
  }

  protected async apply(location: DeletedLocation): Promise<AppliedLogContext> {
    return this.locationContentsCascade.deleteContentsOf(location);
  }
}
