export type DeadLetterReason = 'exhausted' | 'non-retryable' | 'corrupt';

export interface ConsumerFailureMetrics {
  messageRetried(input: { eventName: string; level: string }): void;
  messageDeadLettered(input: {
    eventName: string;
    reason: DeadLetterReason;
  }): void;
}
