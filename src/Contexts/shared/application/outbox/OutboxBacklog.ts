export interface OutboxBacklog {
  oldestPendingCreatedAt(): Promise<Date | undefined>;
}
