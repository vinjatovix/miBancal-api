import {
  EventAlreadyClaimedException,
  type ProcessedEventsRepository
} from '../../domain/events/index.js';
import type { AppLogger } from '../../plugins/index.js';
import type { UnitOfWork } from '../interfaces/index.js';
import type { DomainEventConsumer } from './DomainEventConsumer.js';
import type { KafkaDomainEventEnvelope } from './KafkaDomainEventEnvelope.js';

export type AppliedLogContext = Readonly<Record<string, unknown>>;

export type IdempotentDomainEventConsumerDependencies = {
  processedEventsRepository: ProcessedEventsRepository;
  unitOfWork: UnitOfWork;
  logger: AppLogger;
};

export abstract class IdempotentDomainEventConsumer<
  TInput
> implements DomainEventConsumer {
  public abstract readonly name: string;
  public abstract readonly eventNames: ReadonlySet<string>;

  protected readonly processedEventsRepository: ProcessedEventsRepository;
  protected readonly unitOfWork: UnitOfWork;
  protected readonly logger: AppLogger;

  constructor({
    processedEventsRepository,
    unitOfWork,
    logger
  }: IdempotentDomainEventConsumerDependencies) {
    this.processedEventsRepository = processedEventsRepository;
    this.unitOfWork = unitOfWork;
    this.logger = logger;
  }

  protected abstract interpret(envelope: KafkaDomainEventEnvelope): TInput;

  protected abstract apply(
    input: TInput,
    envelope: KafkaDomainEventEnvelope
  ): Promise<AppliedLogContext>;

  public async handle(envelope: KafkaDomainEventEnvelope): Promise<void> {
    const { eventId, eventName, aggregateId } = envelope;

    if (this.isForeign(eventName)) {
      this.logger.debug('Domain event ignored by consumer', {
        eventId,
        eventName
      });
      return;
    }

    if (await this.isAlreadyProcessed(eventId)) {
      this.logDuplicate(envelope);
      return;
    }

    const input = this.interpret(envelope);

    try {
      await this.claimAndApply(input, envelope);
    } catch (error: unknown) {
      if (error instanceof EventAlreadyClaimedException) {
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

  private isForeign(eventName: string): boolean {
    return !this.eventNames.has(eventName);
  }

  private async isAlreadyProcessed(eventId: string): Promise<boolean> {
    return this.processedEventsRepository.has(this.name, eventId);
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

  private async claimAndApply(
    input: TInput,
    envelope: KafkaDomainEventEnvelope
  ): Promise<void> {
    const { eventId, eventName, aggregateId } = envelope;

    const context = await this.unitOfWork.run(async () => {
      // Stamped at processing time, never earlier than the broker's copy
      // of the event, so the claim's TTL outlasts the topic retention.
      await this.processedEventsRepository.claim(this.name, eventId);
      return this.apply(input, envelope);
    });

    this.logger.info('Domain event applied', {
      ...context,
      eventId,
      eventName,
      aggregateId,
      ...(envelope.causationId !== undefined
        ? { causationId: envelope.causationId }
        : {})
    });
  }
}
