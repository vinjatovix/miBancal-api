import type { OutboxDispatchRepository } from '../../../../../../src/Contexts/shared/application/outbox/index.js';

export class DispatchRepositoryFake implements OutboxDispatchRepository {
  readonly dispatched = new Map<string, Date>();
  markFailure: Error | undefined;

  markDispatched(eventId: string, dispatchedAt: Date): Promise<void> {
    if (this.markFailure !== undefined) return Promise.reject(this.markFailure);
    this.dispatched.set(eventId, dispatchedAt);
    return Promise.resolve();
  }

  isDispatched(eventId: string): Promise<boolean> {
    return Promise.resolve(this.dispatched.has(eventId));
  }
}
