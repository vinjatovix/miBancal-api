import type {
  OutboxRecord,
  OverdueQuery,
  PendingOutboxReader,
  PendingPageQuery
} from '../../../../../../src/Contexts/shared/application/outbox/index.js';
import type { DispatchRepositoryFake } from './dispatchRepositoryFake.js';

export class PendingOutboxFake implements PendingOutboxReader {
  readonly queries: PendingPageQuery[] = [];
  readonly stored: OutboxRecord[] = [];
  readFailures: Error[] = [];

  constructor(
    private readonly dispatches: DispatchRepositoryFake,
    private readonly pageSize: number
  ) {}

  nextPage(query: PendingPageQuery): Promise<OutboxRecord[]> {
    this.queries.push(query);
    const failure = this.readFailures.shift();
    if (failure !== undefined) return Promise.reject(failure);

    return Promise.resolve(
      this.stored
        .filter(
          ({ eventId, createdAt }) =>
            !this.dispatches.dispatched.has(eventId) &&
            createdAt <= query.storedBefore &&
            (query.afterId === undefined || eventId > query.afterId)
        )
        .sort((a, b) => (a.eventId < b.eventId ? -1 : 1))
        .slice(0, this.pageSize)
    );
  }

  hasOverdue({ storedBefore, exceptIds }: OverdueQuery): Promise<boolean> {
    return Promise.resolve(
      this.stored.some(
        ({ eventId, createdAt }) =>
          !this.dispatches.dispatched.has(eventId) &&
          createdAt <= storedBefore &&
          !exceptIds.includes(eventId)
      )
    );
  }
}
