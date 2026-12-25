import type {
  ChangeStream,
  ChangeStreamInsertDocument,
  Collection,
  Document,
  ResumeToken
} from 'mongodb';

import type {
  LiveReaderHealth,
  OutboxEventDelivery,
  OutboxProgressRepository,
  OutboxSearch,
  OutboxTailer,
  OutboxTailerStatus
} from '../../application/outbox/index.js';
import type { AppLogger } from '../../plugins/logger.plugin.js';
import { isUnresumableChangeStreamError } from '../persistence/mongo/mongoErrorCodes.js';
import { toOutboxRecord } from './toOutboxRecord.js';

export type OutboxTailerConfig = {
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: number;
  OUTBOX_WORKER_RECONNECT_MAX_MS: number;
};

export type ChangeStreamOutboxTailerDependencies = {
  outboxCollection: Collection<Document>;
  outboxEventDelivery: OutboxEventDelivery;
  outboxProgressRepository: OutboxProgressRepository;
  pendingEventSweeper: OutboxSearch;
  liveReaderHealth: Omit<LiveReaderHealth, 'sentBySearch' | 'silentForMs'>;
  logger: AppLogger;
  workerConfig: OutboxTailerConfig;
};

type DiscardReason =
  'otherCollection' | 'refusedByDatabase' | 'silentSinceOpened';

/**
 * It can miss events, for example when its position is lost. The search sends
 * those, so a reopened stream may start from now.
 */
export class ChangeStreamOutboxTailer implements OutboxTailer {
  private readonly outboxCollection: Collection<Document>;
  private readonly delivery: OutboxEventDelivery;
  private readonly outboxProgressRepository: OutboxProgressRepository;
  private readonly search: OutboxSearch;
  private readonly health: ChangeStreamOutboxTailerDependencies['liveReaderHealth'];
  private readonly logger: AppLogger;
  private readonly config: OutboxTailerConfig;

  private running = false;
  private startedAt: Date | undefined;
  private lastForwardedId: string | undefined;
  private currentStream: ChangeStream<Document> | undefined;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private resolveReconnect: (() => void) | undefined;
  private receiving: Promise<void> | undefined;
  private hasUnprovenPosition = false;

  constructor({
    outboxCollection,
    outboxEventDelivery,
    outboxProgressRepository,
    pendingEventSweeper,
    liveReaderHealth,
    logger,
    workerConfig
  }: ChangeStreamOutboxTailerDependencies) {
    this.outboxCollection = outboxCollection;
    this.delivery = outboxEventDelivery;
    this.outboxProgressRepository = outboxProgressRepository;
    this.search = pendingEventSweeper;
    this.health = liveReaderHealth;
    this.logger = logger;
    this.config = workerConfig;
  }

  public status(): OutboxTailerStatus {
    return {
      running: this.running,
      ...(this.startedAt !== undefined ? { startedAt: this.startedAt } : {}),
      ...(this.lastForwardedId !== undefined
        ? { lastForwardedId: this.lastForwardedId }
        : {})
    };
  }

  public async start(): Promise<void> {
    this.startedAt = new Date();
    this.running = true;
    try {
      await this.runUntilStopped(await this.loadPosition());
    } finally {
      this.running = false;
    }
  }

  public async stop(): Promise<void> {
    this.running = false;
    const resolve = this.resolveReconnect;
    this.clearDelay();
    resolve?.();

    const stream = this.currentStream;
    this.currentStream = undefined;
    if (stream !== undefined) {
      await this.closeStream(stream);
    }
    // The worker disconnects from Kafka and MongoDB next. A send cut there is
    // repeated at the next start, or taken for a refusal. If it fails, the event
    // stays pending.
    await Promise.allSettled([this.receiving]);
  }

  public async discardUnprovenPosition(): Promise<void> {
    if (this.hasUnprovenPosition) {
      await this.discardPosition('silentSinceOpened');
    }
  }

  private async runUntilStopped(initialToken?: ResumeToken): Promise<void> {
    let resumeToken = initialToken;
    let reconnecting = false;
    let backoff = this.config.OUTBOX_WORKER_RECONNECT_INITIAL_MS;

    while (this.running) {
      try {
        await this.watchLive(resumeToken, reconnecting);
        return;
      } catch (error) {
        if (!this.running) {
          return;
        }
        reconnecting = true;
        if (
          resumeToken !== undefined &&
          isUnresumableChangeStreamError(error)
        ) {
          await this.discardPosition('refusedByDatabase');
          resumeToken = undefined;
          backoff = this.config.OUTBOX_WORKER_RECONNECT_INITIAL_MS;
          continue;
        }

        this.logger.warn(
          'Outbox tailer live watch interrupted; reconnecting',
          error
        );
        await this.delay(backoff);
        backoff = Math.min(
          backoff * 2,
          this.config.OUTBOX_WORKER_RECONNECT_MAX_MS
        );
        resumeToken = await this.reloadResumeTokenOrKeep(resumeToken);
      }
    }
  }

  private openInsertStream(resumeToken?: ResumeToken): ChangeStream<Document> {
    const options: Document = {};
    if (resumeToken !== undefined) {
      options.resumeAfter = resumeToken;
    }

    return this.outboxCollection.watch<Document>(
      [{ $match: { operationType: 'insert' } }],
      options
    );
  }

  private async watchLive(
    resumeToken: ResumeToken,
    reconnecting: boolean
  ): Promise<void> {
    const stream = this.openInsertStream(resumeToken);
    this.currentStream = stream;
    this.hasUnprovenPosition = resumeToken !== undefined;
    // Counted from here too, so that an opening that never ends is noticed.
    this.health.streamOpened();
    this.health.waitingForEvents();

    try {
      // The driver opens the stream on the first read, not in `watch`. Only
      // then can the search cover what the previous stream missed.
      const first = await stream.tryNext();
      this.health.streamOpened();
      if (reconnecting) this.search.trigger();
      if (first !== null) await this.receive(first);
      this.health.waitingForEvents();

      for await (const change of stream) {
        await this.receive(change);
        this.health.waitingForEvents();
      }
    } finally {
      this.currentStream = undefined;
      this.health.streamClosed();
      await this.closeStream(stream);
    }
  }

  private receive(change: Document): Promise<void> {
    this.receiving = this.deliverInsert(change);

    return this.receiving;
  }

  private async deliverInsert(change: Document): Promise<void> {
    this.health.eventReceived();
    this.hasUnprovenPosition = false;
    if (!this.running) return;

    const { _id: position, fullDocument } =
      change as ChangeStreamInsertDocument<Document>;
    const record = toOutboxRecord(fullDocument);
    const { outcome } = await this.delivery.deliver(record);
    if (outcome === 'delivered') this.lastForwardedId = record.eventId;

    await this.outboxProgressRepository.save({
      resumeToken: position,
      ...(this.lastForwardedId !== undefined && {
        lastForwardedId: this.lastForwardedId
      })
    });
  }

  private async loadPosition(): Promise<ResumeToken> {
    const progress = await this.outboxProgressRepository.load();
    this.lastForwardedId = progress.lastForwardedId;
    if (progress.isPositionOfOtherCollection) {
      await this.discardPosition('otherCollection');
    }
    return progress.resumeToken;
  }

  private async discardPosition(reason: DiscardReason): Promise<void> {
    this.hasUnprovenPosition = false;
    this.logger.warn('Outbox saved position discarded', undefined, { reason });
    try {
      await this.outboxProgressRepository.discard();
    } catch (error) {
      // The reader continues without the position. If it is still stored at the
      // next load, it is discarded again.
      this.logger.warn(
        'Outbox tailer could not delete its saved position',
        error
      );
    }
  }

  private async reloadResumeTokenOrKeep(
    current: ResumeToken
  ): Promise<ResumeToken> {
    try {
      return await this.loadPosition();
    } catch (error) {
      // Mongo can be transiently unreachable mid-reconnect (primary election,
      // paused dev cluster). Surviving it keeps the worker from dying and
      // crash-looping on the platform; the backoff loop retries until it heals.
      this.logger.warn(
        'Outbox tailer could not reload progress; retrying with the last known resume token',
        error
      );
      return current;
    }
  }

  private async closeStream(stream: ChangeStream<Document>): Promise<void> {
    try {
      await stream.close();
    } catch (error) {
      this.logger.warn('Outbox tailer failed to close change stream', error);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      this.resolveReconnect = resolve;
      this.reconnectTimer = setTimeout(() => {
        this.clearDelay();
        resolve();
      }, ms);
      this.reconnectTimer.unref?.();
    });
  }

  private clearDelay(): void {
    if (this.reconnectTimer !== undefined) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = undefined;
    }
    this.resolveReconnect = undefined;
  }
}
