export interface OutboxTailerStatus {
  readonly running: boolean;
  readonly startedAt?: Date;
  readonly lastForwardedId?: string;
}
