import type { Document } from 'mongodb';

import type {
  OutboxRecord,
  TraceContext
} from '../../application/outbox/index.js';

export const toOutboxRecord = (document: Document): OutboxRecord => ({
  eventId: document._id as string,
  eventName: document.eventName as string,
  aggregateId: document.aggregateId as string,
  occurredAt: document.occurredAt as Date,
  payload: document.payload as object,
  createdAt: document.createdAt as Date,
  ...(document.traceContext
    ? { traceContext: document.traceContext as TraceContext }
    : {}),
  ...(typeof document.causationId === 'string'
    ? { causationId: document.causationId }
    : {})
});
