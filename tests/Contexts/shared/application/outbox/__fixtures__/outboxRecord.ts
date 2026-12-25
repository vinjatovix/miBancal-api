import type { OutboxRecord } from '../../../../../../src/Contexts/shared/application/outbox/index.js';

export const outboxRecord = (
  eventId: string,
  overrides: Partial<OutboxRecord> = {}
): OutboxRecord => ({
  eventId,
  eventName: 'bed.deleted',
  aggregateId: `aggregate-${eventId}`,
  occurredAt: new Date('2026-12-24T09:00:00.000Z'),
  payload: { bedId: `bed-${eventId}` },
  createdAt: new Date('2026-12-24T09:00:00.000Z'),
  ...overrides
});
