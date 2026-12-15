import type { Counter, Meter } from '@opentelemetry/api';

import type {
  ConsumerFailureMetrics,
  DeadLetterReason
} from '../../application/consumers/ConsumerFailureMetrics.js';

const RETRY_MESSAGES_METRIC = 'agro.consumer.retry.messages';
const DLQ_MESSAGES_METRIC = 'agro.consumer.dlq.messages';
const MESSAGE_UNIT = '{message}';

const CONSUMER_METRIC_ATTRIBUTE_NAMES = {
  eventName: 'agro.event.name',
  retryLevel: 'agro.retry.level',
  dlqReason: 'agro.dlq.reason'
} as const;

const OTHER_EVENT_NAME = '_OTHER';

const DEAD_LETTER_REASONS: readonly DeadLetterReason[] = [
  'exhausted',
  'non-retryable',
  'corrupt'
];

export type OtelConsumerFailureMetricsDependencies = {
  meter: Meter;
  eventNames: ReadonlySet<string>;
  retryLevels: readonly string[];
};

export class OtelConsumerFailureMetrics implements ConsumerFailureMetrics {
  private readonly eventNames: ReadonlySet<string>;
  private readonly retries: Counter;
  private readonly deadLetters: Counter;

  constructor({
    meter,
    eventNames,
    retryLevels
  }: OtelConsumerFailureMetricsDependencies) {
    this.eventNames = eventNames;
    this.retries = meter.createCounter(RETRY_MESSAGES_METRIC, {
      description: 'Messages the consumer worker sent to a retry topic.',
      unit: MESSAGE_UNIT
    });
    this.deadLetters = meter.createCounter(DLQ_MESSAGES_METRIC, {
      description:
        'Messages the consumer worker sent to the dead letter topic.',
      unit: MESSAGE_UNIT
    });
    this.startKnownSeriesAtZero(retryLevels);
  }

  messageRetried({
    eventName,
    level
  }: {
    eventName: string;
    level: string;
  }): void {
    this.retries.add(1, this.retryAttributes(eventName, level));
  }

  messageDeadLettered({
    eventName,
    reason
  }: {
    eventName: string;
    reason: DeadLetterReason;
  }): void {
    this.deadLetters.add(1, this.deadLetterAttributes(eventName, reason));
  }

  // A series born with its first increment hides that increment from
  // `increase`, so the first dead letter would never fire the alert.
  private startKnownSeriesAtZero(retryLevels: readonly string[]): void {
    for (const eventName of this.eventNames) {
      for (const level of retryLevels) {
        this.retries.add(0, this.retryAttributes(eventName, level));
      }
      for (const reason of DEAD_LETTER_REASONS) {
        this.deadLetters.add(0, this.deadLetterAttributes(eventName, reason));
      }
    }
  }

  // The name comes from a Kafka message: bounding it stops a corrupt message
  // from creating new series.
  private boundedEventName(eventName: string): string {
    return this.eventNames.has(eventName) ? eventName : OTHER_EVENT_NAME;
  }

  private retryAttributes(
    eventName: string,
    level: string
  ): Record<string, string> {
    return {
      [CONSUMER_METRIC_ATTRIBUTE_NAMES.eventName]:
        this.boundedEventName(eventName),
      [CONSUMER_METRIC_ATTRIBUTE_NAMES.retryLevel]: level
    };
  }

  private deadLetterAttributes(
    eventName: string,
    reason: DeadLetterReason
  ): Record<string, string> {
    return {
      [CONSUMER_METRIC_ATTRIBUTE_NAMES.eventName]:
        this.boundedEventName(eventName),
      [CONSUMER_METRIC_ATTRIBUTE_NAMES.dlqReason]: reason
    };
  }
}
