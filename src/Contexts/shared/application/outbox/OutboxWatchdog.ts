import type { AppLogger } from '../../plugins/logger.plugin.js';
import type { LiveReaderHealth } from './LiveReaderHealth.js';
import type { OutboxEventDelivery } from './OutboxEventDelivery.js';
import type { OutboxTailer } from './OutboxTailer.js';
import type { OutboxTailerStatus } from './OutboxTailerStatus.js';
import type { PendingOutboxReader } from './PendingOutboxReader.js';
import type { WatchdogClock } from './WatchdogClock.js';
import type { WatchdogScheduler } from './WatchdogScheduler.js';

export interface OutboxWatchdogConfig {
  intervalMs: number;
  stallTimeoutMs: number;
  /** Age from which the search should already have sent an event. */
  overdueAfterMs: number;
  /** Longest wait for the discard of a position before the exit. */
  discardTimeoutMs: number;
}

export interface OutboxWatchdogDependencies {
  tailer: OutboxTailer;
  pendingOutboxReader: Pick<PendingOutboxReader, 'hasOverdue'>;
  delivery: Pick<
    OutboxEventDelivery,
    'settledAttempts' | 'refusedIds' | 'lastDeliveredAt'
  >;
  liveReaderHealth: Pick<LiveReaderHealth, 'silentForMs'>;
  clock: WatchdogClock;
  now: () => number;
  scheduler: WatchdogScheduler;
  logger: AppLogger;
  exit: (code: number) => void;
  config: OutboxWatchdogConfig;
}

export class OutboxWatchdog {
  private readonly tailer: OutboxTailer;
  private readonly pendingOutboxReader: Pick<PendingOutboxReader, 'hasOverdue'>;
  private readonly delivery: OutboxWatchdogDependencies['delivery'];
  private readonly liveReaderHealth: Pick<LiveReaderHealth, 'silentForMs'>;
  private readonly clock: WatchdogClock;
  private readonly now: () => number;
  private readonly scheduler: WatchdogScheduler;
  private readonly logger: AppLogger;
  private readonly exit: (code: number) => void;
  private readonly config: OutboxWatchdogConfig;

  private stopped = true;
  private isTicking = false;
  private lastSeenSettledAttempts = 0;
  private stalledSince: number | undefined;

  constructor({
    tailer,
    pendingOutboxReader,
    delivery,
    liveReaderHealth,
    clock,
    now,
    scheduler,
    logger,
    exit,
    config
  }: OutboxWatchdogDependencies) {
    this.tailer = tailer;
    this.pendingOutboxReader = pendingOutboxReader;
    this.delivery = delivery;
    this.liveReaderHealth = liveReaderHealth;
    this.clock = clock;
    this.now = now;
    this.scheduler = scheduler;
    this.logger = logger;
    this.exit = exit;
    this.config = config;
  }

  public start(): void {
    this.lastSeenSettledAttempts = this.delivery.settledAttempts;
    this.stalledSince = undefined;
    this.stopped = false;
    this.scheduler.start(this.config.intervalMs, () => {
      void this.tick();
    });
  }

  public stop(): void {
    this.stopped = true;
    this.scheduler.stop();
  }

  private async tick(): Promise<void> {
    if (this.stopped || this.isTicking) {
      return;
    }

    this.isTicking = true;
    try {
      await this.evaluateTick();
    } finally {
      this.isTicking = false;
    }
  }

  private async evaluateTick(): Promise<void> {
    const status = this.tailer.status();
    if (!status.running) {
      this.exitForStoppedTailer(status);
      return;
    }

    const silentForMs = this.liveReaderHealth.silentForMs() ?? 0;
    if (silentForMs > this.config.stallTimeoutMs) {
      await this.exitForSilentReader(status, silentForMs);
      return;
    }

    if (this.hasSettledSinceLastCheck()) this.stalledSince = undefined;

    const overdue = await this.hasOverdueEvents();
    if (overdue === undefined || this.stopped) return;
    if (!overdue) {
      this.stalledSince = undefined;
      return;
    }

    this.checkStall(status);
  }

  private hasSettledSinceLastCheck(): boolean {
    const { settledAttempts } = this.delivery;
    const settled = settledAttempts !== this.lastSeenSettledAttempts;
    this.lastSeenSettledAttempts = settledAttempts;

    return settled;
  }

  private async hasOverdueEvents(): Promise<boolean | undefined> {
    try {
      return await this.pendingOutboxReader.hasOverdue({
        storedBefore: new Date(this.now() - this.config.overdueAfterMs),
        exceptIds: [...this.delivery.refusedIds]
      });
    } catch (error) {
      this.logger.warn('Outbox watchdog pending work check failed', error);
      return undefined;
    }
  }

  private checkStall(status: OutboxTailerStatus): void {
    const now = this.clock.now();
    this.stalledSince ??= now;
    const elapsedMs = now - this.stalledSince;
    if (elapsedMs <= this.config.stallTimeoutMs) return;

    this.logger.error(
      'Outbox worker forwarding stalled with pending work',
      undefined,
      {
        elapsedMs,
        stallTimeoutMs: this.config.stallTimeoutMs,
        ...this.lastDelivery(status)
      }
    );
    this.exit(1);
  }

  private exitForStoppedTailer(status: OutboxTailerStatus): void {
    this.logger.error('Outbox worker tailer stopped unexpectedly', undefined, {
      running: false,
      ...this.lastDelivery(status)
    });
    this.exit(1);
  }

  private async exitForSilentReader(
    { lastForwardedId }: OutboxTailerStatus,
    silentForMs: number
  ): Promise<void> {
    this.logger.error(
      'Outbox live reader stopped receiving events',
      undefined,
      {
        silentForMs,
        stallTimeoutMs: this.config.stallTimeoutMs,
        lastForwardedId
      }
    );
    try {
      await this.discardWithinLimit();
    } finally {
      this.exit(1);
    }
  }

  private async discardWithinLimit(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, this.config.discardTimeoutMs);
    });
    try {
      await Promise.race([this.tailer.discardUnprovenPosition(), limit]);
    } catch (error) {
      this.logger.warn(
        'Outbox watchdog could not discard the saved position',
        error
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private lastDelivery({ lastForwardedId }: OutboxTailerStatus): {
    lastForwardedId: string | undefined;
    lastDeliveredAt: string | undefined;
  } {
    return {
      lastForwardedId,
      lastDeliveredAt: this.delivery.lastDeliveredAt?.toISOString()
    };
  }
}
