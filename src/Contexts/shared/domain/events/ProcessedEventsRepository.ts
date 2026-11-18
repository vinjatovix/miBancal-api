export interface ProcessedEventsRepository {
  claim(consumer: string, eventId: string, processedAt?: Date): Promise<void>;
  has(consumer: string, eventId: string): Promise<boolean>;
  count(): Promise<number>;
  /** Seconds a claim lasts before it expires; `undefined` when claims never expire. */
  claimTtlSeconds(): Promise<number | undefined>;
}
