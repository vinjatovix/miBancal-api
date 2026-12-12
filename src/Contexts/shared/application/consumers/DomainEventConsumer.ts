import type { KafkaDomainEventEnvelope } from './KafkaDomainEventEnvelope.js';

export interface DomainEventConsumer {
  readonly name: string;
  readonly eventNames: ReadonlySet<string>;
  handle(envelope: KafkaDomainEventEnvelope): Promise<void>;
}
