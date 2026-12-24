import type { Collection, Document } from 'mongodb';

import { up as createOutbox } from '../../../../../migrations/scripts/20261114120000-create-outbox-collection.js';
import { up as createOutboxProgress } from '../../../../../migrations/scripts/20261114130000-create-outbox-progress-collection.js';
import {
  type EventForwarder,
  LiveReaderHealth,
  OutboxEventDelivery,
  type OutboxRecord
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import {
  ChangeStreamOutboxTailer,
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

type OutboxDoc = Document & { _id: string };

const CONFIG: OutboxTailerConfig = {
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: 10,
  OUTBOX_WORKER_RECONNECT_MAX_MS: 20
};

const noopLogger = (): AppLogger => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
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

const buildTailer = (forwarder: EventForwarder): ChangeStreamOutboxTailer => {
  const logger = noopLogger();

  return new ChangeStreamOutboxTailer({
    outboxCollection: context.db.collection<Document>('outbox'),
    outboxEventDelivery: new OutboxEventDelivery({
      eventForwarder: forwarder,
      outboxDispatchRepository: new MongoOutboxDispatchRepository({
        db: context.db
      }),
      clock: new MonotonicWatchdogClock(),
      logger
    }),
    outboxProgressRepository: new MongoOutboxProgressRepository({
      db: context.db
    }),
    pendingEventSweeper: { trigger: () => undefined },
    liveReaderHealth: new LiveReaderHealth({
      clock: new MonotonicWatchdogClock(),
      now: Date.now,
      marginMs: 10_000
    }),
    logger,
    workerConfig: CONFIG
  });
};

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

afterAll(async () => {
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
});
