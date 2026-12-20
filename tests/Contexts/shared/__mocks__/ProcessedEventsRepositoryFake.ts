import {
  EventAlreadyClaimedException,
  type ProcessedEventsRepository
} from '../../../../src/Contexts/shared/domain/events/index.js';

/** In-memory claims: a second claim of the same key is refused, as in MongoDB. */
export class ProcessedEventsRepositoryFake implements ProcessedEventsRepository {
  private readonly claims = new Set<string>();

  constructor(private readonly ttlSeconds?: number) {}

  claim(consumer: string, eventId: string): Promise<void> {
    const key = `${consumer}#${eventId}`;
    if (this.claims.has(key)) {
      return Promise.reject(
        new EventAlreadyClaimedException(consumer, eventId)
      );
    }

    this.claims.add(key);
    return Promise.resolve();
  }

  has(consumer: string, eventId: string): Promise<boolean> {
    return Promise.resolve(this.claims.has(`${consumer}#${eventId}`));
  }

  count(): Promise<number> {
    return Promise.resolve(this.claims.size);
  }

  claimTtlSeconds(): Promise<number | undefined> {
    return Promise.resolve(this.ttlSeconds);
  }

  claimed(): string[] {
    return [...this.claims];
  }
}
