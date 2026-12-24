import type { AppLogger } from '../../plugins/logger.plugin.js';
import type { EventForwarder } from './EventForwarder.js';
import { EventRefusedError } from './EventRefusedError.js';
import type { OutboxDispatchRepository } from './OutboxDispatchRepository.js';
import type { OutboxRecord } from './OutboxRecord.js';
import type { WatchdogClock } from './WatchdogClock.js';

export type DeliveryOutcome = 'delivered' | 'alreadyDelivered' | 'refused';

export type DeliveryResult = {
  outcome: DeliveryOutcome;
  /** Present only for the caller that started the send. */
  sendStartedAt?: number;
};

export type OutboxEventDeliveryDependencies = {
  eventForwarder: EventForwarder;
  outboxDispatchRepository: OutboxDispatchRepository;
  clock: WatchdogClock;
  logger: AppLogger;
};

/** Both readers share it, so that an event that both find is sent once. */
export class OutboxEventDelivery {
  private readonly eventForwarder: EventForwarder;
  private readonly outboxDispatchRepository: OutboxDispatchRepository;
  private readonly clock: WatchdogClock;
  private readonly logger: AppLogger;

  private readonly inProgress = new Map<string, Promise<DeliveryResult>>();
  private readonly refused = new Set<string>();
  private settled = 0;
  private deliveredAt: Date | undefined;

  constructor({
    eventForwarder,
    outboxDispatchRepository,
    clock,
    logger
  }: OutboxEventDeliveryDependencies) {
    this.eventForwarder = eventForwarder;
    this.outboxDispatchRepository = outboxDispatchRepository;
    this.clock = clock;
    this.logger = logger;
  }

  get settledAttempts(): number {
    return this.settled;
  }

  get refusedIds(): ReadonlySet<string> {
    return this.refused;
  }

  get lastDeliveredAt(): Date | undefined {
    return this.deliveredAt;
  }

  async deliver(record: OutboxRecord): Promise<DeliveryResult> {
    const shared = this.inProgress.get(record.eventId);
    if (shared !== undefined) {
      const { outcome } = await shared;
      return { outcome };
    }

    const attempt = this.attempt(record);
    this.inProgress.set(record.eventId, attempt);
    try {
      return await attempt;
    } finally {
      this.inProgress.delete(record.eventId);
    }
  }

  private async attempt(record: OutboxRecord): Promise<DeliveryResult> {
    const sendStartedAt = this.clock.now();
    if (await this.outboxDispatchRepository.isDispatched(record.eventId)) {
      this.refused.delete(record.eventId);
      return { outcome: 'alreadyDelivered' };
    }

    try {
      await this.eventForwarder.forward(record);
    } catch (error) {
      if (!(error instanceof EventRefusedError)) throw error;
      this.noteRefusal(record, error);
      return { outcome: 'refused', sendStartedAt };
    }

    const dispatchedAt = new Date();
    await this.outboxDispatchRepository.markDispatched(
      record.eventId,
      dispatchedAt
    );
    this.deliveredAt = dispatchedAt;
    this.settled += 1;
    this.refused.delete(record.eventId);

    return { outcome: 'delivered', sendStartedAt };
  }

  private noteRefusal(
    { eventId, eventName }: OutboxRecord,
    error: EventRefusedError
  ): void {
    this.settled += 1;
    if (this.refused.has(eventId)) return;

    this.refused.add(eventId);
    this.logger.error('Outbox event refused by the broker', error.cause, {
      eventId,
      eventName
    });
  }
}
