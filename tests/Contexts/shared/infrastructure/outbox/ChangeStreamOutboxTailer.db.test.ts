import type { Collection, Document } from 'mongodb';
import type { Mocked } from 'vitest';

import { up as createOutbox } from '../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { up as createOutboxProgress } from '../../../../../migrations/scripts/20261114130000-create-outbox-progress-collection.js';
import {
  type EventForwarder,
  LiveReaderHealth,
  OutboxEventDelivery,
  type OutboxRecord,
  PendingEventSweeper
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import {
  ChangeStreamOutboxTailer,
  IntervalWatchdogScheduler,
  MongoPendingOutboxReader,
  MonotonicWatchdogClock,
  type OutboxTailerConfig
} from '../../../../../src/Contexts/shared/infrastructure/outbox/index.js';
import { MongoOutboxDispatchRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxDispatchRepository.js';
import { MongoOutboxProgressRepository } from '../../../../../src/Contexts/shared/infrastructure/persistence/mongo/MongoOutboxProgressRepository.js';
import type { AppLogger } from '../../../../../src/Contexts/shared/plugins/logger.plugin.js';
import {
  createDbTestContext,
  type DbTestContext
} from '../../../../shared/infrastructure/persistence/mongo/dbTestContext.js';
import { POSITION_OF_OTHER_CLUSTER } from './__fixtures__/positionOfOtherCluster.js';

type OutboxDoc = Document & { _id: string };

const CONFIG: OutboxTailerConfig = {
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: 10,
  OUTBOX_WORKER_RECONNECT_MAX_MS: 20
};

const noopLogger = (): AppLogger => ({
  debug: vi.fn(),
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn()
});

class RecordingForwarder implements EventForwarder {
  public readonly forwarded: OutboxRecord[] = [];

  forward(record: OutboxRecord): Promise<void> {
    this.forwarded.push(record);
    return Promise.resolve();
  }

  ids(): string[] {
    return this.forwarded.map((record) => record.eventId);
  }
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const waitFor = async (
  predicate: () => boolean,
  timeoutMs = 8000
): Promise<void> => {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('waitFor timed out');
    }
    await sleep(25);
  }
};

let context: DbTestContext;
let outbox: Collection<OutboxDoc>;
let seq = 0;

const makeId = (): string =>
  `01931000-0000-7000-8000-${String(++seq).padStart(12, '0')}`;

const insertOutbox = async (
  overrides: Partial<OutboxDoc> = {}
): Promise<string> => {
  const id = overrides._id ?? makeId();
  const document: OutboxDoc = {
    _id: id,
    eventName: 'bed.deleted',
    aggregateId: `agg-${id}`,
    occurredAt: new Date(),
    payload: { id },
    createdAt: new Date(),
    ...overrides
  };
  await outbox.insertOne(document);
  return id;
};

const buildReaders = (forwarder: EventForwarder) => {
  const logger = noopLogger();
  const outboxCollection = context.db.collection<Document>('outbox');
  const liveReaderHealth = new LiveReaderHealth({
    clock: new MonotonicWatchdogClock(),
    now: Date.now,
    marginMs: 10_000
  });
  const outboxEventDelivery = new OutboxEventDelivery({
    eventForwarder: forwarder,
    outboxDispatchRepository: new MongoOutboxDispatchRepository({
      db: context.db
    }),
    clock: new MonotonicWatchdogClock(),
    logger
  });
  const sweeper = new PendingEventSweeper({
    pendingOutboxReader: new MongoPendingOutboxReader({
      outboxCollection,
      workerConfig: { OUTBOX_WORKER_FALLBACK_BATCH_SIZE: 100 }
    }),
    outboxEventDelivery,
    liveReaderHealth,
    scheduler: new IntervalWatchdogScheduler(),
    logger,
    now: Date.now,
    config: { intervalMs: 60_000, marginMs: 0 }
  });
  const tailer = new ChangeStreamOutboxTailer({
    outboxCollection,
    outboxEventDelivery,
    outboxProgressRepository: new MongoOutboxProgressRepository({
      db: context.db
    }),
    pendingEventSweeper: { trigger: () => undefined },
    liveReaderHealth,
    logger,
    workerConfig: CONFIG
  });

  return { tailer, sweeper, logger, liveReaderHealth };
};

const buildTailer = (forwarder: EventForwarder): ChangeStreamOutboxTailer =>
  buildReaders(forwarder).tailer;

beforeAll(async () => {
  context = await createDbTestContext();
  await createOutbox(context.db);
  await createOutboxProgress(context.db);
  outbox = context.db.collection<OutboxDoc>('outbox');
});

beforeEach(async () => {
  await context.reset();
  seq = 0;
});

const createOutboxAgain = async (): Promise<void> => {
  await context.db.dropCollection('outbox');
  await createOutbox(context.db);
};

afterAll(async () => {
  await createOutboxAgain();
  await context.close();
});

describe('ChangeStreamOutboxTailer (real change stream)', () => {
  describe('live forwarding', () => {
    it('forwards live inserts exactly once, in ascending _id order, with full payload', async () => {
      const forwarder = new RecordingForwarder();
      const tailer = buildTailer(forwarder);
      const started = tailer.start();

      await sleep(200);
      const id1 = await insertOutbox();
      const id2 = await insertOutbox();

      await waitFor(() => forwarder.forwarded.length === 2);
      await tailer.stop();
      await started;

      expect(forwarder.ids()).toEqual([id1, id2]);
      expect(forwarder.forwarded[0]).toMatchObject({
        eventId: id1,
        eventName: 'bed.deleted',
        aggregateId: `agg-${id1}`,
        payload: { id: id1 }
      });
    });

    it('never forwards inserts from a rolled-back transaction', async () => {
      const forwarder = new RecordingForwarder();
      const tailer = buildTailer(forwarder);
      const started = tailer.start();
      await sleep(200);

      const session = context.client.startSession();
      const rolledBackId = makeId();
      try {
        await session
          .withTransaction(async () => {
            await outbox.insertOne(
              {
                _id: rolledBackId,
                eventName: 'x',
                aggregateId: 'x',
                occurredAt: new Date(),
                payload: {},
                createdAt: new Date()
              },
              { session }
            );
            throw new Error('force rollback');
          })
          .catch(() => undefined);
      } finally {
        await session.endSession();
      }

      const committedId = await insertOutbox();
      await waitFor(() => forwarder.ids().includes(committedId));
      await tailer.stop();
      await started;

      expect(forwarder.ids()).not.toContain(rolledBackId);
    });

    it('stays idle with no spurious forwards when the outbox receives nothing', async () => {
      const forwarder = new RecordingForwarder();
      const tailer = buildTailer(forwarder);
      const started = tailer.start();

      await sleep(400);
      await tailer.stop();
      await started;

      expect(forwarder.forwarded).toHaveLength(0);
    });
  });

  describe('restart resume', () => {
    it('resumes from the stored token without replaying already-forwarded events', async () => {
      const forwarderA = new RecordingForwarder();
      const tailerA = buildTailer(forwarderA);
      const startedA = tailerA.start();
      await sleep(200);

      const id1 = await insertOutbox();
      await waitFor(() => forwarderA.ids().includes(id1));
      await tailerA.stop();
      await startedA;

      const id2 = await insertOutbox();

      const forwarderB = new RecordingForwarder();
      const tailerB = buildTailer(forwarderB);
      const startedB = tailerB.start();

      await waitFor(() => forwarderB.ids().includes(id2));
      await tailerB.stop();
      await startedB;

      expect(forwarderB.ids()).toEqual([id2]);
      expect(forwarderB.ids()).not.toContain(id1);
    });
  });

  describe('a saved position that is not usable', () => {
    const DISCARDED = 'Outbox saved position discarded';

    type StartedReader = {
      forwarder: RecordingForwarder;
      tailer: ChangeStreamOutboxTailer;
      logger: Mocked<AppLogger>;
      waitUntilOpen: () => Promise<void>;
      stop: () => Promise<void>;
    };

    const startWithoutWaiting = (): StartedReader => {
      const forwarder = new RecordingForwarder();
      const { tailer, logger, liveReaderHealth } = buildReaders(forwarder);
      const opened = vi.spyOn(liveReaderHealth, 'streamOpened');
      const closed = vi.spyOn(liveReaderHealth, 'streamClosed');
      const started = tailer.start();

      return {
        forwarder,
        tailer,
        logger: logger as Mocked<AppLogger>,
        // Noted when it starts to open and again when it is open; a refused
        // opening notes only the first.
        waitUntilOpen: () =>
          waitFor(
            () => opened.mock.calls.length === closed.mock.calls.length + 2
          ),
        stop: async () => {
          await tailer.stop();
          await started;
        }
      };
    };

    const start = async (): Promise<StartedReader> => {
      const reader = startWithoutWaiting();
      await reader.waitUntilOpen();

      return reader;
    };

    const savePositionOfOneEvent = async (): Promise<void> => {
      const { forwarder, stop } = await start();
      const id = await insertOutbox();
      await waitFor(() => forwarder.ids().includes(id));
      await stop();
    };

    const savedProgress = (): Promise<Document | null> =>
      context.db.collection<OutboxDoc>('outbox_progress').findOne({});

    const expectNewEventToArrive = async ({
      forwarder
    }: StartedReader): Promise<void> => {
      const id = await insertOutbox();
      await waitFor(() => forwarder.ids().includes(id));
    };

    const discardReasons = ({ logger }: StartedReader): unknown[] =>
      logger.warn.mock.calls
        .filter(([message]) => message === DISCARDED)
        .map(([, , meta]) => meta);

    it('is discarded when the collection was created again, and new events arrive', async () => {
      await savePositionOfOneEvent();
      await createOutboxAgain();

      const reader = await start();

      expect(discardReasons(reader)).toEqual([{ reason: 'otherCollection' }]);
      expect(await savedProgress()).not.toHaveProperty('resumeToken');
      await expectNewEventToArrive(reader);
      await reader.stop();
    });

    it('is discarded when it is of another cluster, and new events arrive', async () => {
      await context.db.collection<OutboxDoc>('outbox_progress').insertOne({
        _id: 'singleton',
        resumeToken: POSITION_OF_OTHER_CLUSTER
      });

      const reader = await start();

      expect(discardReasons(reader)).toEqual([{ reason: 'refusedByDatabase' }]);
      await expectNewEventToArrive(reader);
      await reader.stop();
    });

    it('is discarded when the database accepts it and nothing arrives, and new events arrive after one restart', async () => {
      await savePositionOfOneEvent();
      await context.db
        .collection('outbox_progress')
        .updateOne({}, { $unset: { collectionUuid: '' } });
      await createOutboxAgain();

      const silent = startWithoutWaiting();
      await sleep(200);
      await insertOutbox();
      await sleep(500);
      expect(silent.forwarder.forwarded).toEqual([]);
      expect(discardReasons(silent)).toEqual([]);

      await silent.tailer.discardUnprovenPosition();
      await silent.stop();
      expect(discardReasons(silent)).toEqual([{ reason: 'silentSinceOpened' }]);

      const restarted = await start();
      expect(discardReasons(restarted)).toEqual([]);
      await expectNewEventToArrive(restarted);
      await restarted.stop();
    });

    it('does not lose the events that were pending', async () => {
      await savePositionOfOneEvent();
      await createOutboxAgain();
      const pending = [await insertOutbox(), await insertOutbox()];
      const forwarder = new RecordingForwarder();
      const { tailer, sweeper } = buildReaders(forwarder);

      const started = tailer.start();
      sweeper.start();
      await waitFor(() => forwarder.forwarded.length === pending.length);
      await sweeper.stop();
      await tailer.stop();
      await started;

      expect(forwarder.ids()).toEqual(pending);
    });

    it('is not discarded after an ordinary restart', async () => {
      await savePositionOfOneEvent();
      const missed = await insertOutbox();

      const reader = await start();
      await waitFor(() => reader.forwarder.ids().includes(missed));
      await reader.stop();

      expect(reader.forwarder.ids()).toEqual([missed]);
      expect(discardReasons(reader)).toEqual([]);
    });
  });
});
