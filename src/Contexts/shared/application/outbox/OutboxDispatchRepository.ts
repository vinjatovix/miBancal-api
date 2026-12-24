export interface OutboxDispatchRepository {
  markDispatched(eventId: string, dispatchedAt: Date): Promise<void>;
  /** `false` also for an event that is not stored. */
  isDispatched(eventId: string): Promise<boolean>;
}
