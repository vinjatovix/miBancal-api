import { type Attributes, SpanKind } from '@opentelemetry/api';

import type { SpanDefinition } from './runInSpan.js';

type MessagingOperation = 'send' | 'process';

const SPAN_KINDS: Record<MessagingOperation, SpanKind> = {
  send: SpanKind.PRODUCER,
  process: SpanKind.CONSUMER
};

export const messagingSpan = (
  operation: MessagingOperation,
  topic: string,
  attributes: Attributes = {}
): Pick<SpanDefinition, 'name' | 'kind' | 'attributes'> => ({
  name: `${operation} ${topic}`,
  kind: SPAN_KINDS[operation],
  attributes: {
    'messaging.operation.name': operation,
    'messaging.operation.type': operation,
    'messaging.system': 'kafka',
    'messaging.destination.name': topic,
    ...attributes
  }
});
