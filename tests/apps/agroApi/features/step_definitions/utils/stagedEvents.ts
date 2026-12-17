import type { KafkaDomainEventEnvelope } from '../../../../../../src/Contexts/shared/application/consumers/index.js';
import { suite } from './suite.js';

export const readStagedEnvelopes = async (): Promise<
  KafkaDomainEventEnvelope[]
> => {
  const outboxDocs = await suite()
    .client.db()
    .collection('outbox')
    .find()
    .sort({ _id: 1 })
    .toArray();

  return outboxDocs.map((doc) => ({
    eventId: doc._id.toString(),
    eventName: doc.eventName as string,
    aggregateId: doc.aggregateId as string,
    occurredAt:
      doc.occurredAt instanceof Date
        ? doc.occurredAt.toISOString()
        : (doc.occurredAt as string),
    payload: (doc.payload ?? {}) as KafkaDomainEventEnvelope['payload'],
    ...(typeof doc.causationId === 'string'
      ? { causationId: doc.causationId }
      : {})
  }));
};
