import type {
  Meter,
  ObservableCallback,
  ObservableGauge
} from '@opentelemetry/api';

import type { OutboxBacklog } from '../../application/outbox/OutboxBacklog.js';
import type { AppLogger } from '../../plugins/logger.plugin.js';

const OUTBOX_LAG_METRIC = 'agro.outbox.lag';
const MILLISECONDS_PER_SECOND = 1000;

export type OutboxLagGaugeDependencies = {
  outboxBacklog: OutboxBacklog;
  logger: AppLogger;
  meter: Meter;
  now: () => number;
};

export class OutboxLagGauge {
  private readonly outboxBacklog: OutboxBacklog;
  private readonly logger: AppLogger;
  private readonly now: () => number;
  private readonly gauge: ObservableGauge;
  private failing = false;
  private started = false;

  constructor({
    outboxBacklog,
    logger,
    meter,
    now
  }: OutboxLagGaugeDependencies) {
    this.outboxBacklog = outboxBacklog;
    this.logger = logger;
    this.now = now;
    this.gauge = meter.createObservableGauge(OUTBOX_LAG_METRIC, {
      description:
        'Seconds the oldest pending outbox event has waited; 0 when none is pending.',
      unit: 's'
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.gauge.addCallback(this.observe);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    this.gauge.removeCallback(this.observe);
  }

  private readonly observe: ObservableCallback = async (result) => {
    try {
      const createdAt = await this.outboxBacklog.oldestPendingCreatedAt();
      result.observe(this.lagSeconds(createdAt));
      this.measured();
    } catch (error) {
      // Observing nothing shows "no data" instead of a stale or made-up lag.
      this.measurementFailed(error);
    }
  };

  private lagSeconds(createdAt: Date | undefined): number {
    if (createdAt === undefined) return 0;
    const waitedMs = this.now() - createdAt.getTime();
    return Math.max(0, waitedMs / MILLISECONDS_PER_SECOND);
  }

  private measured(): void {
    if (!this.failing) return;
    this.failing = false;
    this.logger.info('Outbox lag measurement recovered');
  }

  private measurementFailed(error: unknown): void {
    if (this.failing) return;
    this.failing = true;
    this.logger.warn('Outbox lag measurement failed', error);
  }
}
