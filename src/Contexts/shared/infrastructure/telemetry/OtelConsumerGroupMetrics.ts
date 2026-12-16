import type { Counter, Meter } from '@opentelemetry/api';

import type { ConsumerGroupMetrics } from '../../application/consumers/ConsumerGroupMetrics.js';

const GROUP_JOINS_METRIC = 'agro.consumer.group.joins';
const JOIN_UNIT = '{join}';

export type OtelConsumerGroupMetricsDependencies = {
  meter: Meter;
};

export class OtelConsumerGroupMetrics implements ConsumerGroupMetrics {
  private readonly joins: Counter;

  constructor({ meter }: OtelConsumerGroupMetricsDependencies) {
    this.joins = meter.createCounter(GROUP_JOINS_METRIC, {
      description: 'Times the consumer worker joined its consumer group.',
      unit: JOIN_UNIT
    });
    // A series born with its first increment hides it from `increase`.
    this.joins.add(0);
  }

  groupJoined(): void {
    this.joins.add(1);
  }
}
