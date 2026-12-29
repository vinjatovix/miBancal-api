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

  claimAll(consumer: string, eventIds: readonly string[]): Promise<void> {
    const keys = eventIds.map((eventId) => `${consumer}#${eventId}`);
    const taken = eventIds.find((_id, index) =>
      this.claims.has(keys[index] ?? '')
    );
    if (taken !== undefined) {
      return Promise.reject(new EventAlreadyClaimedException(consumer, taken));
    }

    keys.forEach((key) => this.claims.add(key));
    return Promise.resolve();
  }

  hasAll(consumer: string, eventIds: readonly string[]): Promise<boolean> {
    return Promise.resolve(
      eventIds.every((eventId) => this.claims.has(`${consumer}#${eventId}`))
    );
  }

  findClaimed(consumer: string, prefix: string): Promise<string[]> {
    const start = `${consumer}#`;

    return Promise.resolve(
      this.claimed()
        .filter((key) => key.startsWith(`${start}${prefix}`))
        .map((key) => key.slice(start.length))
    );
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
