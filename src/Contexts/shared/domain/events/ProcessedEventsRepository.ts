export interface ProcessedEventsRepository {
  /**
   * Records a claim on an event id for a given consumer.
   *
   * @throws {EventAlreadyClaimedException} When the same consumer already claimed the event.
   * This is the only lost-claim signal.
   */
  claim(consumer: string, eventId: string, processedAt?: Date): Promise<void>;
  has(consumer: string, eventId: string): Promise<boolean>;
  count(): Promise<number>;
  /** Seconds a claim lasts before it expires; `undefined` when claims never expire. */
  claimTtlSeconds(): Promise<number | undefined>;
}
