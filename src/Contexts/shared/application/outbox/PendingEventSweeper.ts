import type { AppLogger } from '../../plugins/logger.plugin.js';
import type { LiveReaderHealth } from './LiveReaderHealth.js';
import type { OutboxEventDelivery } from './OutboxEventDelivery.js';
import type { OutboxRecord } from './OutboxRecord.js';
import type { OutboxSearch } from './OutboxSearch.js';
import type { PendingOutboxReader } from './PendingOutboxReader.js';
import type { WatchdogScheduler } from './WatchdogScheduler.js';

export type PendingEventSweeperConfig = {
  intervalMs: number;
  /** Age from which an event no longer belongs to the live reader alone. */
  marginMs: number;
};

export type PendingEventSweeperDependencies = {
  pendingOutboxReader: PendingOutboxReader;
  outboxEventDelivery: OutboxEventDelivery;
  liveReaderHealth: Pick<LiveReaderHealth, 'sentBySearch'>;
  scheduler: WatchdogScheduler;
  logger: AppLogger;
  now: () => number;
  config: PendingEventSweeperConfig;
};

type PassTally = {
  delivered: number;
  oldestAgeMs: number;
  refused: number;
};

/** Progress belongs to the live reader: saving it here could skip events. */
export class PendingEventSweeper implements OutboxSearch {
  private readonly pendingOutboxReader: PendingOutboxReader;
  private readonly delivery: OutboxEventDelivery;
  private readonly liveReaderHealth: Pick<LiveReaderHealth, 'sentBySearch'>;
  private readonly scheduler: WatchdogScheduler;
  private readonly logger: AppLogger;
  private readonly now: () => number;
  private readonly config: PendingEventSweeperConfig;

  private stopped = true;
  private inProgress: Promise<void> | undefined;
  private anotherPassRequested = false;
  private isFirstPass = true;
  private lastLoggedRefusals = 0;

  constructor({
    pendingOutboxReader,
    outboxEventDelivery,
    liveReaderHealth,
    scheduler,
    logger,
    now,
    config
  }: PendingEventSweeperDependencies) {
    this.pendingOutboxReader = pendingOutboxReader;
    this.delivery = outboxEventDelivery;
    this.liveReaderHealth = liveReaderHealth;
    this.scheduler = scheduler;
    this.logger = logger;
    this.now = now;
    this.config = config;
  }

  start(): void {
    this.stopped = false;
    this.scheduler.start(this.config.intervalMs, () => {
      this.startUnlessInProgress();
    });
    this.startUnlessInProgress();
  }

  trigger(): void {
    if (this.inProgress !== undefined) this.anotherPassRequested = true;
    this.startUnlessInProgress();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.scheduler.stop();
    await this.inProgress;
  }

  private startUnlessInProgress(): void {
    if (this.stopped || this.inProgress !== undefined) return;

    this.inProgress = this.runRequestedPasses().finally(() => {
      this.inProgress = undefined;
    });
  }

  private async runRequestedPasses(): Promise<void> {
    do {
      this.anotherPassRequested = false;
      await this.runPass();
    } while (this.anotherPassRequested && !this.stopped);
  }

  private async runPass(): Promise<void> {
    const tally: PassTally = { delivered: 0, oldestAgeMs: 0, refused: 0 };
    try {
      await this.deliverPending(tally);
      if (!this.stopped) this.logRefusals(tally.refused);
    } catch (error) {
      this.logger.warn('Outbox search interrupted', error);
    }
    this.logDeliveries(tally);
    this.isFirstPass = false;
  }

  private async deliverPending(tally: PassTally): Promise<void> {
    const storedBefore = new Date(this.now() - this.config.marginMs);
    let afterId: string | undefined;

    while (!this.stopped) {
      const page = await this.pendingOutboxReader.nextPage({
        storedBefore,
        ...(afterId !== undefined && { afterId })
      });
      const last = page.at(-1);
      if (last === undefined) return;

      for (const record of page) {
        if (this.stopped) return;
        await this.deliver(record, tally);
      }
      afterId = last.eventId;
    }
  }

  private async deliver(record: OutboxRecord, tally: PassTally): Promise<void> {
    // The live reader does not receive again an event that was refused before.
    const wasRefused = this.delivery.refusedIds.has(record.eventId);
    const { outcome, sendStartedAt } = await this.delivery.deliver(record);
    if (outcome === 'refused') tally.refused += 1;
    if (outcome !== 'delivered' || sendStartedAt === undefined) return;

    if (!wasRefused) {
      this.liveReaderHealth.sentBySearch({
        storedAt: record.createdAt,
        sendStartedAt
      });
    }
    tally.delivered += 1;
    tally.oldestAgeMs = Math.max(
      tally.oldestAgeMs,
      this.now() - record.createdAt.getTime()
    );
  }

  private logDeliveries({ delivered, oldestAgeMs }: PassTally): void {
    if (delivered === 0) return;

    const meta = { events: delivered, oldestAgeMs };
    if (this.isFirstPass) {
      this.logger.info(
        'Outbox search delivered the events that waited at start',
        meta
      );
      return;
    }
    this.logger.warn(
      'Outbox search delivered events the live reader had not sent',
      undefined,
      meta
    );
  }

  private logRefusals(refusedEvents: number): void {
    if (refusedEvents !== 0 && refusedEvents !== this.lastLoggedRefusals) {
      this.logger.warn(
        'Outbox events refused by the broker remain pending',
        undefined,
        { refusedEvents }
      );
      this.lastLoggedRefusals = refusedEvents;
    }
  }
}
