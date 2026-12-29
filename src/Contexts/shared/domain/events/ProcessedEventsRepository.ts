export interface ProcessedEventsRepository {
  /**
   * Records a claim on an event id for a given consumer.
   *
   * @throws {EventAlreadyClaimedException} When the same consumer already claimed the event.
   * This is the only lost-claim signal.
   */
  claim(consumer: string, eventId: string, processedAt?: Date): Promise<void>;
  /**
   * Records several claims, all or none inside a unit of work.
   *
   * @throws {EventAlreadyClaimedException} When the same consumer already claimed any of them.
   */
  claimAll(consumer: string, eventIds: readonly string[]): Promise<void>;
  has(consumer: string, eventId: string): Promise<boolean>;
  hasAll(consumer: string, eventIds: readonly string[]): Promise<boolean>;
  /** The claimed event ids that start with `prefix`, taken literally. */
  findClaimed(consumer: string, prefix: string): Promise<string[]>;
  count(): Promise<number>;
  /** Seconds a claim lasts before it expires; `undefined` when claims never expire. */
  claimTtlSeconds(): Promise<number | undefined>;
}
