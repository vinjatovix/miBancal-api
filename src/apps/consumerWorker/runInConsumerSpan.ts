import type {
  KafkaDomainEventEnvelope,
  MessageHeaders
} from '../../Contexts/shared/application/consumers/index.js';
import { messagingSpan } from '../../Contexts/shared/infrastructure/telemetry/messagingSpan.js';
import { runInSpan } from '../../Contexts/shared/infrastructure/telemetry/runInSpan.js';
import { extractTraceContext } from '../../Contexts/shared/infrastructure/telemetry/traceContext.js';

export type ConsumedMessage = {
  topic: string;
  envelope: KafkaDomainEventEnvelope;
  headers: MessageHeaders;
};

export const runInConsumerSpan = <T>(
  { topic, envelope, headers }: ConsumedMessage,
  attempt: number,
  operation: () => Promise<T>
): Promise<T> =>
  runInSpan(
    {
      ...messagingSpan('process', topic, {
        'messaging.message.id': envelope.eventId,
        'agro.event.name': envelope.eventName,
        'agro.retry.attempt': attempt
      }),
      parent: extractTraceContext(headers)
    },
    operation
  );
