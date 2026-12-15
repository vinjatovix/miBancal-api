import type { Collection, Document } from 'mongodb';

import type { OutboxBacklog } from '../../application/outbox/OutboxBacklog.js';

const PENDING_INDEX_HINT = 'outbox_processedAt_id';
// A slow database must not hold the metrics collection back.
const MEASUREMENT_TIMEOUT_MS = 2000;

export type MongoOutboxBacklogDependencies = {
  outboxCollection: Collection<Document>;
};

export class MongoOutboxBacklog implements OutboxBacklog {
  private readonly outboxCollection: Collection<Document>;

  constructor({ outboxCollection }: MongoOutboxBacklogDependencies) {
    this.outboxCollection = outboxCollection;
  }

  async oldestPendingCreatedAt(): Promise<Date | undefined> {
    const document = await this.outboxCollection.findOne(
      { processedAt: null },
      {
        sort: { _id: 1 },
        projection: { _id: 0, createdAt: 1 },
        hint: PENDING_INDEX_HINT,
        maxTimeMS: MEASUREMENT_TIMEOUT_MS
      }
    );
    const createdAt: unknown = document?.createdAt;

    return createdAt instanceof Date ? createdAt : undefined;
  }
}
