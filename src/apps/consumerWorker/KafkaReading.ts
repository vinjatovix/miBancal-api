import type { Consumer } from 'kafkajs';

import type {
  DependencyHeartbeatGauge,
  OtelConsumerGroupMetrics
} from '../../Contexts/shared/infrastructure/telemetry/index.js';

export type OnDefinitiveStop = (error: unknown) => void;

export type ScheduleDelay = (
  callback: () => void,
  delayMs: number
) => () => void;

export const scheduleWithSetTimeout: ScheduleDelay = (callback, delayMs) => {
  const timer = setTimeout(callback, delayMs);
  return () => {
    clearTimeout(timer);
  };
};

export type KafkaReadingDependencies = {
  consumer: Pick<Consumer, 'on' | 'events'>;
  heartbeatGauge: Pick<DependencyHeartbeatGauge, 'heartbeat'>;
  consumerGroupMetrics: Pick<OtelConsumerGroupMetrics, 'groupJoined'>;
  onDefinitiveStop: OnDefinitiveStop;
  scheduleDelay?: ScheduleDelay;
};

type PendingJoin = {
  succeed: () => void;
  fail: (error: unknown) => void;
};

// Build it once for each consumer: a second one would count each join twice.
export class KafkaReading {
  private readonly onDefinitiveStop: OnDefinitiveStop;
  private readonly scheduleDelay: ScheduleDelay;
  private readonly pendingResumes = new Set<() => void>();

  private pendingJoin: PendingJoin | undefined;
  private hasJoined = false;
  private hasStoppedForGood = false;

  constructor({
    consumer,
    heartbeatGauge,
    consumerGroupMetrics,
    onDefinitiveStop,
    scheduleDelay
  }: KafkaReadingDependencies) {
    this.onDefinitiveStop = onDefinitiveStop;
    this.scheduleDelay = scheduleDelay ?? scheduleWithSetTimeout;

    consumer.on(consumer.events.HEARTBEAT, () => {
      heartbeatGauge.heartbeat('kafka');
    });
    consumer.on(consumer.events.GROUP_JOIN, () => {
      consumerGroupMetrics.groupJoined();
      this.joined();
    });
    consumer.on(consumer.events.CRASH, ({ payload }) => {
      if (!payload.restart) this.stoppedForGood(payload.error);
    });
    consumer.on(consumer.events.STOP, () => {
      this.cancelPendingResumes();
    });
  }

  /** Call it before `run()`: kafkajs can join or crash before that resolves. */
  nextJoin(): Promise<void> {
    const join = new Promise<void>((resolve, reject) => {
      this.pendingJoin = { succeed: resolve, fail: reject };
    });
    // An attempt that fails before it waits for its join leaves this unread.
    join.catch(() => undefined);

    return join;
  }

  resumeAfter(resume: () => void, delayMs: number): void {
    const cancel = this.scheduleDelay(() => {
      this.pendingResumes.delete(cancel);
      resume();
    }, delayMs);
    this.pendingResumes.add(cancel);
  }

  private joined(): void {
    this.hasJoined = true;
    this.pendingJoin?.succeed();
    this.pendingJoin = undefined;
  }

  private stoppedForGood(error: unknown): void {
    if (!this.hasJoined) {
      this.pendingJoin?.fail(error);
      this.pendingJoin = undefined;
      return;
    }

    if (this.hasStoppedForGood) return;
    this.hasStoppedForGood = true;
    this.onDefinitiveStop(error);
  }

  // kafkajs discards the group when it stops, and resuming a partition without
  // one throws. The next group reads the deferred message again.
  private cancelPendingResumes(): void {
    for (const cancel of this.pendingResumes) cancel();
    this.pendingResumes.clear();
  }
}
