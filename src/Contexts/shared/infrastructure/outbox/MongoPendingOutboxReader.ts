import type { Collection, Document } from 'mongodb';

import type {
  OutboxRecord,
  OverdueQuery,
  PendingOutboxReader,
  PendingPageQuery
} from '../../application/outbox/index.js';
import { toOutboxRecord } from './toOutboxRecord.js';

const PENDING_INDEX_HINT = 'outbox_processedAt_id';

export type MongoPendingOutboxReaderDependencies = {
  outboxCollection: Collection<Document>;
  workerConfig: { OUTBOX_WORKER_FALLBACK_BATCH_SIZE: number };
};

export class MongoPendingOutboxReader implements PendingOutboxReader {
  private readonly outboxCollection: Collection<Document>;
  private readonly pageSize: number;

  constructor({
    outboxCollection,
    workerConfig
  }: MongoPendingOutboxReaderDependencies) {
    this.outboxCollection = outboxCollection;
    this.pageSize = workerConfig.OUTBOX_WORKER_FALLBACK_BATCH_SIZE;
  }

  async nextPage({
    storedBefore,
    afterId
  }: PendingPageQuery): Promise<OutboxRecord[]> {
    // `processedAt` is never stored as null, so null matches only its absence,
    // and the equality lets the index serve the `_id` order without a sort.
    const documents = await this.outboxCollection
      .find({
        processedAt: null,
        createdAt: { $lte: storedBefore },
        ...(afterId !== undefined && { _id: { $gt: afterId } })
      } as Document)
      .sort({ _id: 1 })
      .hint(PENDING_INDEX_HINT)
      .limit(this.pageSize)
      .toArray();

    return documents.map(toOutboxRecord);
  }

  async hasOverdue({
    storedBefore,
    exceptIds
  }: OverdueQuery): Promise<boolean> {
    const overdue = await this.outboxCollection.findOne(
      {
        processedAt: null,
        createdAt: { $lte: storedBefore },
        _id: { $nin: exceptIds }
      } as Document,
      { projection: { _id: 1 }, hint: PENDING_INDEX_HINT }
    );

    return overdue !== null;
  }
}
