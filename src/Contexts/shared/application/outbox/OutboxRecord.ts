import type { TraceContext } from './TraceContext.js';

export interface OutboxRecord {
  eventId: string;
  eventName: string;
  aggregateId: string;
  occurredAt: Date;
  payload: object;
  createdAt: Date;
  traceContext?: TraceContext;
  causationId?: string;
}
