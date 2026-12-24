import type { OutboxRecord } from './OutboxRecord.js';

export type PendingPageQuery = {
  storedBefore: Date;
  afterId?: string;
};

export type OverdueQuery = {
  storedBefore: Date;
  exceptIds: readonly string[];
};

/**
 * Only the absence of a delivery record makes an event pending: ids do not
 * follow the order in which events are stored.
 */
export interface PendingOutboxReader {
  nextPage(query: PendingPageQuery): Promise<OutboxRecord[]>;
  hasOverdue(query: OverdueQuery): Promise<boolean>;
}
