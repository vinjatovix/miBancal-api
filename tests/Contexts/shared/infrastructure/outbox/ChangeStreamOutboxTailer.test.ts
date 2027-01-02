import type { Collection, Document } from 'mongodb';

import {
  type EventForwarder,
  EventRefusedError,
  type LoadedOutboxProgress,
  OutboxEventDelivery,
  type OutboxProgress,
  type OutboxProgressRepository,
  type OutboxRecord
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import {
  ChangeStreamOutboxTailer,
  type OutboxTailerConfig
} from '../../../../../src/Contexts/shared/infrastructure/outbox/index.js';
import { deferred } from '../../application/outbox/__fixtures__/deferred.js';
import { DispatchRepositoryFake } from '../../application/outbox/__fixtures__/dispatchRepositoryFake.js';
import { fakeLogger } from '../mailer/fakeLogger.js';

type InsertChange = { _id: Document; fullDocument: Document };

type StreamScript = {
  inserts?: InsertChange[];
  throwError?: Error;
  block?: boolean;
};

const tick = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const mongoError = (code: number, codeName?: string): Error =>
  Object.assign(
    new Error(`mongo error ${code}`),
    codeName === undefined ? { code } : { code, codeName }
  );

class FakeChangeStream {
  public closed = false;
  private resolveBlock?: () => void;
  private readonly inserts: InsertChange[];

  constructor(private readonly script: StreamScript) {
    this.inserts = [...(script.inserts ?? [])];
  }

  tryNext(): Promise<Document | null> {
    const first = this.inserts.shift();
    if (first !== undefined) return Promise.resolve(first);
    if (this.script.throwError !== undefined) {
      return Promise.reject(this.script.throwError);
    }
    return Promise.resolve(null);
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<Document> {
    await Promise.resolve();
    for (const change of this.inserts) {
      yield change;
    }
    if (this.script.throwError !== undefined) {
      throw this.script.throwError;
    }
    if (this.script.block && !this.closed) {
      await new Promise<void>((resolve) => {
        this.resolveBlock = resolve;
      });
    }
  }

  close(): Promise<void> {
    this.closed = true;
    this.resolveBlock?.();
    return Promise.resolve();
  }
}

type WatchCall = { options: { resumeAfter?: Document } };

class FakeOutboxCollection {
  public readonly watchCalls: WatchCall[] = [];
  private readonly streams: FakeChangeStream[];

  constructor(streamScripts: StreamScript[]) {
    this.streams = streamScripts.map((script) => new FakeChangeStream(script));
  }

  watch(_pipeline: unknown, options: { resumeAfter?: Document }): unknown {
    this.watchCalls.push({ options });
    return this.streams.shift() ?? new FakeChangeStream({ block: true });
  }
}

const buildProgressRepository = (progress: LoadedOutboxProgress) => ({
  load: vi
    .fn<() => Promise<LoadedOutboxProgress>>()
    .mockResolvedValue(progress),
  save: vi
    .fn<(...args: [OutboxProgress]) => Promise<void>>()
    .mockResolvedValue(undefined),
  discard: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
});

const buildStatefulProgressRepository = (initial: OutboxProgress = {}) => {
  let state: OutboxProgress = { ...initial };
  return {
    load: vi
      .fn<() => Promise<OutboxProgress>>()
      .mockImplementation(() => Promise.resolve({ ...state })),
    save: vi
      .fn<(...args: [OutboxProgress]) => Promise<void>>()
      .mockImplementation((progress: OutboxProgress) => {
        state = { ...progress };
        return Promise.resolve();
      }),
    discard: vi.fn<() => Promise<void>>().mockImplementation(() => {
      const { resumeToken: _position, ...rest } = state;
      state = rest;
      return Promise.resolve();
    })
  };
};

const resolvingForwarder = () => ({
  forward: vi
    .fn<(...args: [OutboxRecord]) => Promise<void>>()
    .mockResolvedValue(undefined)
});

const CONFIG: OutboxTailerConfig = {
  OUTBOX_WORKER_RECONNECT_INITIAL_MS: 1,
  OUTBOX_WORKER_RECONNECT_MAX_MS: 2
};

const outboxDocument = (id: string): Document => ({
  _id: id,
  eventName: 'bed.deleted',
  aggregateId: `agg-${id}`,
  occurredAt: new Date('2026-11-14T10:00:00.000Z'),
  payload: { id },
  createdAt: new Date('2026-11-14T10:00:01.000Z')
});

const insert = (id: string, token: Document): InsertChange => ({
  _id: token,
  fullDocument: outboxDocument(id)
});

const buildTailer = (
  collection: FakeOutboxCollection,
  progress: LoadedOutboxProgress = {},
  forwarder: EventForwarder = resolvingForwarder(),
  progressRepository: OutboxProgressRepository = buildProgressRepository(
    progress
  )
) => {
  const dispatches = new DispatchRepositoryFake();
  const logger = fakeLogger();
  const search = { trigger: vi.fn<() => void>() };
  const save = vi.spyOn(progressRepository, 'save');
  const discard = vi.spyOn(progressRepository, 'discard');
  const reported: string[] = [];
  const report = (state: string) => () => {
    reported.push(state);
  };
  const tailer = new ChangeStreamOutboxTailer({
    outboxCollection: collection as unknown as Collection<Document>,
    outboxEventDelivery: new OutboxEventDelivery({
      eventForwarder: forwarder,
      outboxDispatchRepository: dispatches,
      clock: { now: () => 0 },
      logger
    }),
    outboxProgressRepository: progressRepository,
    pendingEventSweeper: search,
    liveReaderHealth: {
      streamOpened: report('opened'),
      streamClosed: report('closed'),
      waitingForEvents: report('waiting'),
      eventReceived: report('received')
    },
    logger,
    workerConfig: CONFIG
  });
  return { tailer, save, discard, dispatches, search, reported, logger };
};

const forwardedIds = (forward: {
  mock: { calls: [OutboxRecord][] };
}): string[] => forward.mock.calls.map((call) => call[0].eventId);

describe('ChangeStreamOutboxTailer', () => {
  describe('live forwarding', () => {
    it('forwards an observed insert carrying the full outbox record', async () => {
      const collection = new FakeOutboxCollection([
        { inserts: [insert('id-1', { _data: 't1' })] }
      ]);
      const forwarder = resolvingForwarder();
      const { tailer } = buildTailer(collection, {}, forwarder);

      await tailer.start();

      expect(forwarder.forward).toHaveBeenCalledTimes(1);
      expect(forwarder.forward).toHaveBeenCalledWith({
        eventId: 'id-1',
        eventName: 'bed.deleted',
        aggregateId: 'agg-id-1',
        occurredAt: new Date('2026-11-14T10:00:00.000Z'),
        payload: { id: 'id-1' },
        createdAt: new Date('2026-11-14T10:00:01.000Z')
      });
    });

    it('forwards multiple inserts in ascending _id order and saves progress after each', async () => {
      const collection = new FakeOutboxCollection([
        {
          inserts: [
            insert('id-1', { _data: 't1' }),
            insert('id-2', { _data: 't2' }),
            insert('id-3', { _data: 't3' })
          ]
        }
      ]);
      const forwarder = resolvingForwarder();
      const { tailer, save } = buildTailer(collection, {}, forwarder);

      await tailer.start();

      expect(forwardedIds(forwarder.forward)).toEqual(['id-1', 'id-2', 'id-3']);
      expect(save).toHaveBeenNthCalledWith(1, {
        resumeToken: { _data: 't1' },
        lastForwardedId: 'id-1'
      });
      expect(save).toHaveBeenNthCalledWith(3, {
        resumeToken: { _data: 't3' },
        lastForwardedId: 'id-3'
      });
    });

    it('performs no forwards and no busy-wait while the stream is idle', async () => {
      const collection = new FakeOutboxCollection([{ block: true }]);
      const forwarder = resolvingForwarder();
      const { tailer, save } = buildTailer(collection, {}, forwarder);

      const started = tailer.start();
      await tick();
      await tailer.stop();
      await started;

      expect(forwarder.forward).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(collection.watchCalls).toHaveLength(1);
    });
  });

  describe('trace context', () => {
    const traceContext = {
      traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01'
    };
    const tracedDocument = { ...outboxDocument('id-1'), traceContext };

    it('forwards the stored trace context', async () => {
      const forwarder = resolvingForwarder();
      const { tailer } = buildTailer(
        new FakeOutboxCollection([
          { inserts: [{ _id: { _data: 't1' }, fullDocument: tracedDocument }] }
        ]),
        {},
        forwarder
      );

      await tailer.start();

      expect(forwarder.forward).toHaveBeenCalledWith(
        expect.objectContaining({ traceContext })
      );
    });

    it('forwards a record without the key when the document has none', async () => {
      const forwarder = resolvingForwarder();
      const { tailer } = buildTailer(
        new FakeOutboxCollection([
          { inserts: [insert('id-1', { _data: 't1' })] }
        ]),
        {},
        forwarder
      );

      await tailer.start();

      expect(forwarder.forward.mock.calls[0]?.[0]).not.toHaveProperty(
        'traceContext'
      );
    });
  });

  describe('events it does not deliver', () => {
    const twoInserts = (): FakeOutboxCollection =>
      new FakeOutboxCollection([
        {
          inserts: [
            insert('id-1', { _data: 't1' }),
            insert('id-2', { _data: 't2' })
          ]
        }
      ]);

    it('saves its position after a refused event and sends the next one', async () => {
      const forwarder = resolvingForwarder();
      forwarder.forward.mockRejectedValueOnce(
        new EventRefusedError('id-1', 'too large')
      );
      const { tailer, save, dispatches } = buildTailer(
        twoInserts(),
        { lastForwardedId: 'id-0' },
        forwarder
      );

      await tailer.start();

      expect(forwardedIds(forwarder.forward)).toEqual(['id-1', 'id-2']);
      expect([...dispatches.dispatched.keys()]).toEqual(['id-2']);
      expect(save.mock.calls).toEqual([
        [{ resumeToken: { _data: 't1' }, lastForwardedId: 'id-0' }],
        [{ resumeToken: { _data: 't2' }, lastForwardedId: 'id-2' }]
      ]);
    });

    it('saves its position after an event already delivered without sending it', async () => {
      const forwarder = resolvingForwarder();
      const { tailer, save, dispatches } = buildTailer(
        twoInserts(),
        {},
        forwarder
      );
      dispatches.dispatched.set('id-1', new Date());

      await tailer.start();

      expect(forwardedIds(forwarder.forward)).toEqual(['id-2']);
      expect(save.mock.calls).toEqual([
        [{ resumeToken: { _data: 't1' } }],
        [{ resumeToken: { _data: 't2' }, lastForwardedId: 'id-2' }]
      ]);
    });

    it('keeps its position when the delivery cannot be recorded', async () => {
      const { tailer, save, dispatches } = buildTailer(
        new FakeOutboxCollection([
          { inserts: [insert('id-1', { _data: 't1' })] },
          { inserts: [] }
        ])
      );
      dispatches.markFailure = new TypeError('no primary');

      await tailer.start();

      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('restart resume', () => {
    it('resumes the live watch from the stored resume token when present', async () => {
      const token = { _data: 'stored-token' };
      const collection = new FakeOutboxCollection([{ inserts: [] }]);
      const { tailer } = buildTailer(
        collection,
        { resumeToken: token, lastForwardedId: 'id-9' },
        resolvingForwarder()
      );

      await tailer.start();

      expect(collection.watchCalls[0]?.options.resumeAfter).toEqual(token);
    });

    it('starts a fresh live watch from now when no progress is stored', async () => {
      const collection = new FakeOutboxCollection([{ inserts: [] }]);
      const { tailer } = buildTailer(collection, {}, resolvingForwarder());

      await tailer.start();

      expect(collection.watchCalls[0]?.options.resumeAfter).toBeUndefined();
    });
  });

  describe('reconnection', () => {
    it.each([286, 136])(
      'reopens the stream from now when the position is gone with code %s',
      async (code) => {
        const collection = new FakeOutboxCollection([
          { throwError: mongoError(code) },
          { inserts: [insert('id-2', { _data: 't2' })] }
        ]);
        const forwarder = resolvingForwarder();
        const { tailer, save } = buildTailer(
          collection,
          { resumeToken: { _data: 'stale' }, lastForwardedId: 'id-1' },
          forwarder
        );

        await tailer.start();

        expect(collection.watchCalls).toHaveLength(2);
        expect(collection.watchCalls[1]?.options.resumeAfter).toBeUndefined();
        expect(forwardedIds(forwarder.forward)).toEqual(['id-2']);
        expect(save).toHaveBeenCalledTimes(1);
      }
    );

    it('resumes from its position after a transient drop', async () => {
      const token = { _data: 'valid-token' };
      const collection = new FakeOutboxCollection([
        { throwError: mongoError(6, 'HostUnreachable') },
        { inserts: [] }
      ]);
      const { tailer } = buildTailer(collection, {
        resumeToken: token,
        lastForwardedId: 'id-1'
      });

      await tailer.start();

      expect(collection.watchCalls).toHaveLength(2);
      expect(collection.watchCalls[1]?.options.resumeAfter).toEqual(token);
    });

    it('asks for a search once the stream is open again, and not on the first opening', async () => {
      const collection = new FakeOutboxCollection([
        {
          inserts: [insert('id-1', { _data: 't1' })],
          throwError: mongoError(6)
        },
        { throwError: mongoError(6) },
        { throwError: mongoError(286) },
        { inserts: [] }
      ]);
      const { tailer, search } = buildTailer(collection);

      await tailer.start();

      expect(collection.watchCalls).toHaveLength(4);
      expect(search.trigger).toHaveBeenCalledTimes(1);
    });

    it('asks for a search without waiting for the first event of the new stream', async () => {
      const forwarder = resolvingForwarder();
      const { tailer, search } = buildTailer(
        new FakeOutboxCollection([
          { throwError: mongoError(6) },
          { inserts: [insert('id-1', { _data: 't1' })] }
        ]),
        {},
        forwarder
      );
      let searchesBeforeSend = 0;
      forwarder.forward.mockImplementation(() => {
        searchesBeforeSend = search.trigger.mock.calls.length;
        return Promise.resolve();
      });

      await tailer.start();

      expect(searchesBeforeSend).toBe(1);
    });

    it('waits longer after each failure, up to the maximum', async () => {
      const wait = vi.spyOn(globalThis, 'setTimeout');
      const { tailer } = buildTailer(
        new FakeOutboxCollection([
          { throwError: mongoError(6) },
          { throwError: mongoError(6) },
          { throwError: mongoError(6) },
          { inserts: [] }
        ])
      );

      await tailer.start();
      const waits = wait.mock.calls.map(([, ms]) => ms);
      wait.mockRestore();

      expect(waits).toEqual([1, 2, 2]);
    });
  });

  describe('a position that is not usable', () => {
    const POSITION = { _data: 'saved' };
    const DISCARDED = 'Outbox saved position discarded';

    const discardReasons = ({
      warn
    }: ReturnType<typeof buildTailer>['logger']): unknown[] =>
      warn.mock.calls
        .filter(([message]) => message === DISCARDED)
        .map(([, , meta]) => meta);

    const waitsDuring = async (run: () => Promise<void>) => {
      const wait = vi.spyOn(globalThis, 'setTimeout');
      await run();
      const waits = wait.mock.calls.map(([, ms]) => ms);
      wait.mockRestore();
      return waits;
    };

    it('is discarded at load when it belongs to another collection', async () => {
      const collection = new FakeOutboxCollection([{ inserts: [] }]);
      const { tailer, discard, logger } = buildTailer(collection, {
        isPositionOfOtherCollection: true,
        lastForwardedId: 'id-1'
      });

      await tailer.start();

      expect(discard).toHaveBeenCalledTimes(1);
      expect(discardReasons(logger)).toEqual([{ reason: 'otherCollection' }]);
      expect(collection.watchCalls[0]?.options.resumeAfter).toBeUndefined();
      expect(tailer.status().lastForwardedId).toBe('id-1');
    });

    it.each([280, 286, 9])(
      'is discarded when the database refuses it with code %i, and new events arrive at once',
      async (code) => {
        const forwarder = resolvingForwarder();
        const collection = new FakeOutboxCollection([
          { throwError: mongoError(code) },
          { inserts: [insert('id-2', { _data: 't2' })] }
        ]);
        const { tailer, discard, logger } = buildTailer(
          collection,
          { resumeToken: POSITION },
          forwarder
        );

        const waits = await waitsDuring(() => tailer.start());

        expect(waits).toEqual([]);
        expect(discard).toHaveBeenCalledTimes(1);
        expect(discardReasons(logger)).toEqual([
          { reason: 'refusedByDatabase' }
        ]);
        expect(collection.watchCalls[1]?.options.resumeAfter).toBeUndefined();
        expect(forwardedIds(forwarder.forward)).toEqual(['id-2']);
      }
    );

    it('waits as for any other failure when the same error arrives without a position in use', async () => {
      const { tailer, discard, logger } = buildTailer(
        new FakeOutboxCollection([
          { throwError: mongoError(280) },
          { throwError: mongoError(280) },
          { throwError: mongoError(280) },
          { inserts: [] }
        ])
      );

      const waits = await waitsDuring(() => tailer.start());

      expect(waits).toEqual([1, 2, 2]);
      expect(discard).not.toHaveBeenCalled();
      expect(discardReasons(logger)).toEqual([]);
    });

    it.each<[string, LoadedOutboxProgress, StreamScript[]]>([
      [
        'of another collection',
        { isPositionOfOtherCollection: true },
        [{ inserts: [] }]
      ],
      [
        'refused by the database',
        { resumeToken: POSITION },
        [{ throwError: mongoError(280) }, { inserts: [] }]
      ]
    ])(
      'does not stop the reader when a position %s cannot be deleted',
      async (_case, progress, streams) => {
        const collection = new FakeOutboxCollection(streams);
        const { tailer, discard, logger } = buildTailer(collection, progress);
        const failure = new TypeError('no primary');
        discard.mockRejectedValue(failure);

        await expect(tailer.start()).resolves.toBeUndefined();

        expect(collection.watchCalls).toHaveLength(streams.length);
        expect(
          collection.watchCalls.at(-1)?.options.resumeAfter
        ).toBeUndefined();
        expect(logger.warn).toHaveBeenCalledWith(
          'Outbox tailer could not delete its saved position',
          failure
        );
      }
    );

    it.each([
      [6, 'HostUnreachable'],
      [189, 'PrimarySteppedDown'],
      [13, 'Unauthorized']
    ])('is kept after error %i, %s', async (code, codeName) => {
      const collection = new FakeOutboxCollection([
        { throwError: mongoError(code, codeName) },
        { inserts: [] }
      ]);
      const { tailer, discard } = buildTailer(collection, {
        resumeToken: POSITION
      });

      await tailer.start();

      expect(discard).not.toHaveBeenCalled();
      expect(collection.watchCalls[1]?.options.resumeAfter).toEqual(POSITION);
    });

    describe('when its stream is silent', () => {
      const startWith = async (
        progress: LoadedOutboxProgress,
        script: StreamScript
      ) => {
        const harness = buildTailer(
          new FakeOutboxCollection([{ block: true, ...script }]),
          progress
        );
        const started = harness.tailer.start();
        await tick();

        return {
          ...harness,
          stop: async () => {
            await harness.tailer.stop();
            await started;
          }
        };
      };

      it('is discarded if nothing arrived since the stream opened from it', async () => {
        const { tailer, discard, logger, stop } = await startWith(
          { resumeToken: POSITION },
          {}
        );

        await tailer.discardUnprovenPosition();
        await stop();

        expect(discard).toHaveBeenCalledTimes(1);
        expect(discardReasons(logger)).toEqual([
          { reason: 'silentSinceOpened' }
        ]);
      });

      it.each<[string, LoadedOutboxProgress, StreamScript]>([
        [
          'an event had arrived',
          { resumeToken: POSITION },
          { inserts: [insert('id-1', { _data: 't1' })] }
        ],
        ['the stream did not open from one', {}, {}]
      ])('is kept if %s', async (_case, progress, script) => {
        const { tailer, discard, stop } = await startWith(progress, script);

        await tailer.discardUnprovenPosition();
        await stop();

        expect(discard).not.toHaveBeenCalled();
      });
    });
  });

  describe('what it reports about its stream', () => {
    const OPENING = ['opened', 'waiting', 'opened'];

    it('waits again after each event, also a refused or an already delivered one', async () => {
      const forwarder = resolvingForwarder();
      forwarder.forward.mockRejectedValueOnce(
        new EventRefusedError('id-1', 'too large')
      );
      const { tailer, dispatches, reported } = buildTailer(
        new FakeOutboxCollection([
          {
            inserts: [
              insert('id-1', { _data: 't1' }),
              insert('id-2', { _data: 't2' }),
              insert('id-3', { _data: 't3' })
            ]
          }
        ]),
        {},
        forwarder
      );
      dispatches.dispatched.set('id-2', new Date());

      await tailer.start();

      expect(reported).toEqual([
        ...OPENING,
        'received',
        'waiting',
        'received',
        'waiting',
        'received',
        'waiting',
        'closed'
      ]);
    });

    it('does not count the time of a send as waiting', async () => {
      const forwarder = resolvingForwarder();
      const { tailer, reported } = buildTailer(
        new FakeOutboxCollection([
          { inserts: [insert('id-1', { _data: 't1' })] }
        ]),
        {},
        forwarder
      );
      let duringSend: string | undefined;
      forwarder.forward.mockImplementation(() => {
        duringSend = reported.at(-1);
        return Promise.resolve();
      });

      await tailer.start();

      expect(duringSend).toBe('received');
    });

    it('reports a new stream after a reconnection', async () => {
      const { tailer, reported } = buildTailer(
        new FakeOutboxCollection([{ throwError: mongoError(6) }, {}])
      );

      await tailer.start();

      expect(reported).toEqual([
        'opened',
        'waiting',
        'closed',
        ...OPENING,
        'waiting',
        'closed'
      ]);
    });
  });

  describe('at-least-once on forward failure', () => {
    it('does not advance progress past a record whose forward rejected', async () => {
      const collection = new FakeOutboxCollection([
        { inserts: [insert('id-1', { _data: 't1' })] },
        { inserts: [] }
      ]);
      const forwarder = {
        forward: vi
          .fn<(...args: [OutboxRecord]) => Promise<void>>()
          .mockRejectedValueOnce(new Error('downstream unavailable'))
          .mockResolvedValue(undefined)
      };
      const { tailer, save } = buildTailer(collection, {}, forwarder);

      await tailer.start();

      expect(save).not.toHaveBeenCalled();
    });

    it('redelivers a live event whose forward failed by resuming from the last saved token', async () => {
      const tokenBefore = { _data: 't0' };
      const tokenFailed = { _data: 't1' };
      const collection = new FakeOutboxCollection([
        { inserts: [insert('id-0', tokenBefore), insert('id-1', tokenFailed)] },
        { inserts: [insert('id-1', tokenFailed)] }
      ]);
      const forwarder = {
        forward: vi
          .fn<(...args: [OutboxRecord]) => Promise<void>>()
          .mockResolvedValueOnce(undefined)
          .mockRejectedValueOnce(new Error('downstream unavailable'))
          .mockResolvedValue(undefined)
      };
      const { tailer, save } = buildTailer(
        collection,
        {},
        forwarder,
        buildStatefulProgressRepository()
      );

      await tailer.start();

      expect(forwardedIds(forwarder.forward)).toEqual(['id-0', 'id-1', 'id-1']);
      expect(collection.watchCalls[1]?.options.resumeAfter).toEqual(
        tokenBefore
      );
      expect(save).toHaveBeenLastCalledWith({
        resumeToken: tokenFailed,
        lastForwardedId: 'id-1'
      });
    });
  });

  describe('resilience to Mongo unavailability', () => {
    const mongoUnavailable = (): Error =>
      Object.assign(new Error('server selection timed out'), {
        name: 'MongoServerSelectionError'
      });

    it('survives a transient Mongo outage while reloading progress and reconnects with the last known token', async () => {
      const token = { _data: 'known-token' };
      const collection = new FakeOutboxCollection([
        { throwError: mongoError(6, 'HostUnreachable') },
        { inserts: [] }
      ]);
      const progressRepository = {
        load: vi
          .fn<() => Promise<OutboxProgress>>()
          .mockResolvedValueOnce({
            resumeToken: token,
            lastForwardedId: 'id-1'
          })
          .mockRejectedValueOnce(mongoUnavailable())
          .mockResolvedValue({ resumeToken: token, lastForwardedId: 'id-1' }),
        save: vi
          .fn<(...args: [OutboxProgress]) => Promise<void>>()
          .mockResolvedValue(undefined),
        discard: vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
      };
      const { tailer } = buildTailer(
        collection,
        {},
        resolvingForwarder(),
        progressRepository
      );

      await expect(tailer.start()).resolves.toBeUndefined();

      expect(collection.watchCalls).toHaveLength(2);
      expect(collection.watchCalls[1]?.options.resumeAfter).toEqual(token);
    });
  });

  describe('status() seam', () => {
    it('reports running false and undefined timestamps before first start', () => {
      const collection = new FakeOutboxCollection([]);
      const { tailer } = buildTailer(collection);

      const status = tailer.status();

      expect(status.running).toBe(false);
      expect(status.startedAt).toBeUndefined();
      expect(status.lastForwardedId).toBeUndefined();
    });

    it('tracks running true and startedAt while active, and running false after stop', async () => {
      const collection = new FakeOutboxCollection([{ block: true }]);
      const { tailer } = buildTailer(collection);

      const startPromise = tailer.start();
      await tick();

      const activeStatus = tailer.status();
      expect(activeStatus.running).toBe(true);
      expect(activeStatus.startedAt).toBeInstanceOf(Date);

      await tailer.stop();
      await startPromise;

      const stoppedStatus = tailer.status();
      expect(stoppedStatus.running).toBe(false);
      expect(stoppedStatus.startedAt).toEqual(activeStatus.startedAt);
    });

    it('reports the last event it delivered', async () => {
      const collection = new FakeOutboxCollection([
        { inserts: [insert('id-1', { _data: 't1' })] }
      ]);
      const { tailer } = buildTailer(collection);

      await tailer.start();

      const status = tailer.status();
      expect(status.lastForwardedId).toBe('id-1');
    });
  });

  describe('stop during a send', () => {
    const stopDuringSend = async () => {
      const send = deferred();
      const forwarder = resolvingForwarder();
      forwarder.forward.mockReturnValueOnce(send.promise);
      const { tailer, save, dispatches } = buildTailer(
        new FakeOutboxCollection([
          {
            inserts: [
              insert('id-1', { _data: 't1' }),
              insert('id-2', { _data: 't2' })
            ],
            block: true
          }
        ]),
        {},
        forwarder
      );
      const started = tailer.start();
      await tick();
      let stopped = false;
      const stopping = tailer.stop().then(() => {
        stopped = true;
      });
      await tick();

      return {
        send,
        save,
        dispatches,
        stopping,
        started,
        isStopped: () => stopped
      };
    };

    it('waits until the delivery is recorded and its position saved, and sends no other event', async () => {
      const { send, save, dispatches, stopping, started, isStopped } =
        await stopDuringSend();
      expect(isStopped()).toBe(false);

      send.resolve();
      await stopping;

      expect(save).toHaveBeenCalledTimes(1);
      await started;
      expect([...dispatches.dispatched.keys()]).toEqual(['id-1']);
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('stops when the send fails, and leaves the event pending', async () => {
      const { send, save, dispatches, stopping, started } =
        await stopDuringSend();

      send.reject(new TypeError('no connection'));

      await expect(stopping).resolves.toBeUndefined();
      await expect(started).resolves.toBeUndefined();
      expect(dispatches.dispatched.size).toBe(0);
      expect(save).not.toHaveBeenCalled();
    });
  });

  describe('causationId propagation', () => {
    it('copies causationId on live insert when present and omits it when absent', async () => {
      const docWithCausation = {
        ...outboxDocument('id-1'),
        causationId: '0193a000-0000-7000-8000-000000000010'
      };
      const docWithoutCausation = outboxDocument('id-2');
      const collection = new FakeOutboxCollection([
        {
          inserts: [
            { _id: { _data: 't1' }, fullDocument: docWithCausation },
            { _id: { _data: 't2' }, fullDocument: docWithoutCausation }
          ]
        }
      ]);
      const forwarder = resolvingForwarder();
      const { tailer } = buildTailer(collection, {}, forwarder);

      await tailer.start();

      expect(forwarder.forward).toHaveBeenCalledTimes(2);
      expect(forwarder.forward.mock.calls[0]?.[0].causationId).toBe(
        '0193a000-0000-7000-8000-000000000010'
      );
      expect(
        'causationId' in (forwarder.forward.mock.calls[1]?.[0] ?? {})
      ).toBe(false);
    });
  });
});
