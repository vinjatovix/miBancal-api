import type { Mock } from 'vitest';

import {
  EventRefusedError,
  OutboxEventDelivery,
  type OutboxRecord,
  PendingEventSweeper,
  type SearchSend
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import { fakeLogger } from '../../infrastructure/mailer/fakeLogger.js';
import { deferred } from './__fixtures__/deferred.js';
import { DispatchRepositoryFake } from './__fixtures__/dispatchRepositoryFake.js';
import { ManualScheduler, settle } from './__fixtures__/manualScheduler.js';
import { outboxRecord } from './__fixtures__/outboxRecord.js';
import { PendingOutboxFake } from './__fixtures__/pendingOutboxFake.js';

const NOW = Date.parse('2026-12-24T12:00:00.000Z');
const MARGIN_MS = 10_000;
const INTERVAL_MS = 30_000;
const PAGE_SIZE = 2;

const AT_START = 'Outbox search delivered the events that waited at start';
const NOT_SENT_LIVE =
  'Outbox search delivered events the live reader had not sent';
const REFUSED_REMAIN = 'Outbox events refused by the broker remain pending';
const INTERRUPTED = 'Outbox search interrupted';

describe('PendingEventSweeper', () => {
  let forward: Mock<(...args: [OutboxRecord]) => Promise<void>>;
  let refusedByBroker: Set<string>;
  let dispatches: DispatchRepositoryFake;
  let outbox: PendingOutboxFake;
  let scheduler: ManualScheduler;
  let logger: ReturnType<typeof fakeLogger>;
  let delivery: OutboxEventDelivery;
  let sweeper: PendingEventSweeper;
  let sentBySearch: Mock<(...args: [SearchSend]) => void>;

  beforeEach(() => {
    refusedByBroker = new Set();
    forward = vi
      .fn<(...args: [OutboxRecord]) => Promise<void>>()
      .mockImplementation(({ eventId }) =>
        refusedByBroker.has(eventId)
          ? Promise.reject(new EventRefusedError(eventId, 'too large'))
          : Promise.resolve()
      );
    dispatches = new DispatchRepositoryFake();
    outbox = new PendingOutboxFake(dispatches, PAGE_SIZE);
    scheduler = new ManualScheduler();
    logger = fakeLogger();
    delivery = new OutboxEventDelivery({
      eventForwarder: { forward },
      outboxDispatchRepository: dispatches,
      clock: { now: () => 0 },
      logger
    });
    sentBySearch = vi.fn<(...args: [SearchSend]) => void>();
    sweeper = new PendingEventSweeper({
      pendingOutboxReader: outbox,
      outboxEventDelivery: delivery,
      liveReaderHealth: { sentBySearch },
      scheduler,
      logger,
      now: () => NOW,
      config: { intervalMs: INTERVAL_MS, marginMs: MARGIN_MS }
    });
  });

  const store = (eventId: string, ageMs = 60_000): void => {
    outbox.stored.push(
      outboxRecord(eventId, { createdAt: new Date(NOW - ageMs) })
    );
  };

  const attempted = (): string[] =>
    forward.mock.calls.map(([{ eventId }]) => eventId);

  const holdNextSend = (): (() => void) => {
    const { promise, resolve } = deferred();
    forward.mockReturnValueOnce(promise);

    return resolve;
  };

  const startAndSettle = async (): Promise<void> => {
    sweeper.start();
    await settle();
  };

  const tickAndSettle = async (): Promise<void> => {
    scheduler.tick();
    await settle();
  };

  it('sends every pending event at start, page after page in id order', async () => {
    for (const id of ['c', 'a', 'e', 'b', 'd']) store(id);

    await startAndSettle();

    expect(attempted()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(outbox.queries.map(({ afterId }) => afterId)).toEqual([
      undefined,
      'b',
      'd',
      'e'
    ]);
  });

  it('leaves an event younger than the margin to the live reader', async () => {
    store('young', MARGIN_MS - 1);
    store('old', MARGIN_MS);

    await startAndSettle();

    expect(attempted()).toEqual(['old']);
  });

  it('searches again on each interval', async () => {
    await startAndSettle();
    expect(scheduler.intervalMs).toBe(INTERVAL_MS);
    store('a');

    await tickAndSettle();

    expect(attempted()).toEqual(['a']);
  });

  it('starts no second pass for a tick during a pass', async () => {
    store('a');
    const release = holdNextSend();
    await startAndSettle();

    await tickAndSettle();
    release();
    await settle();

    expect(attempted()).toEqual(['a']);
    expect(outbox.queries).toHaveLength(2);
  });

  it('runs one more pass after the current one when a reconnection asks for it', async () => {
    store('b');
    const release = holdNextSend();
    await startAndSettle();
    sweeper.trigger();
    sweeper.trigger();
    store('a');

    release();
    await settle();

    expect(attempted()).toEqual(['b', 'a']);
    expect(outbox.queries).toHaveLength(4);
  });

  it('searches at once when a reconnection asks for it between passes', async () => {
    await startAndSettle();
    store('a');

    sweeper.trigger();
    await settle();

    expect(attempted()).toEqual(['a']);
  });

  it('tries a refused event in its place on every pass and continues with the next ones', async () => {
    store('b');
    refusedByBroker.add('b');
    await startAndSettle();
    store('a');
    store('c');

    await tickAndSettle();
    await tickAndSettle();

    expect(attempted()).toEqual(['b', 'a', 'b', 'c', 'b']);
  });

  it('ends the pass when the broker is unavailable, and the next one starts again', async () => {
    store('a');
    store('b');
    const unavailable = new TypeError('no connection');
    await startAndSettle();
    dispatches.dispatched.clear();
    forward.mockClear();
    forward.mockRejectedValueOnce(unavailable);

    await tickAndSettle();

    expect(attempted()).toEqual(['a']);
    expect(logger.warn).toHaveBeenCalledWith(INTERRUPTED, unavailable);

    await tickAndSettle();

    expect(attempted()).toEqual(['a', 'a', 'b']);
  });

  it('ends the pass when the database is unavailable, and the next one starts again', async () => {
    store('a');
    const unavailable = new TypeError('no primary');
    outbox.readFailures = [unavailable];

    await startAndSettle();
    expect(logger.warn).toHaveBeenCalledWith(INTERRUPTED, unavailable);
    await tickAndSettle();

    expect(attempted()).toEqual(['a']);
  });

  it('waits for the send in progress when it stops, and starts no other', async () => {
    store('a');
    store('b');
    const release = holdNextSend();
    await startAndSettle();
    let stopped = false;

    const stopping = sweeper.stop().then(() => {
      stopped = true;
    });
    await settle();
    expect(stopped).toBe(false);
    release();
    await stopping;
    sweeper.trigger();
    await tickAndSettle();

    expect(attempted()).toEqual(['a']);
    expect(dispatches.dispatched.has('a')).toBe(true);
  });

  describe('what it reports for the health of the live reader', () => {
    it('reports each event that it delivered, with the start of its send', async () => {
      store('a');

      await startAndSettle();

      expect(sentBySearch.mock.calls).toEqual([
        [{ storedAt: new Date(NOW - 60_000), sendStartedAt: 0 }]
      ]);
    });

    it('does not report an event that was refused, not even when a later pass delivers it', async () => {
      store('a');
      refusedByBroker.add('a');
      await startAndSettle();
      refusedByBroker.clear();

      await tickAndSettle();

      expect(dispatches.dispatched.has('a')).toBe(true);
      expect(sentBySearch).not.toHaveBeenCalled();
    });

    it('does not report a send that the live reader started', async () => {
      await startAndSettle();
      store('a');
      const release = holdNextSend();
      const live = delivery.deliver(outbox.stored[0] ?? outboxRecord('a'));

      await tickAndSettle();
      release();
      await live;
      await settle();

      expect(sentBySearch).not.toHaveBeenCalled();
    });
  });

  describe('log entries', () => {
    it('reports the events that waited at start as normal', async () => {
      store('a', 60_000);
      store('b', 90_000);

      await startAndSettle();

      expect(logger.info).toHaveBeenCalledWith(AT_START, {
        events: 2,
        oldestAgeMs: 90_000
      });
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('warns about the events that a later pass delivers', async () => {
      await startAndSettle();
      store('a', 45_000);

      await tickAndSettle();

      expect(logger.warn).toHaveBeenCalledWith(NOT_SENT_LIVE, undefined, {
        events: 1,
        oldestAgeMs: 45_000
      });
      expect(logger.info).not.toHaveBeenCalled();
    });

    it('reports what a pass delivered before it was interrupted', async () => {
      await startAndSettle();
      store('a');
      store('b');
      forward
        .mockResolvedValueOnce()
        .mockRejectedValueOnce(new TypeError('no connection'));

      await tickAndSettle();

      expect(logger.warn.mock.calls.map(([message]) => message)).toEqual([
        INTERRUPTED,
        NOT_SENT_LIVE
      ]);
    });

    it('does not count an event whose send another reader started', async () => {
      await startAndSettle();
      store('a');
      const release = holdNextSend();
      const live = delivery.deliver(outbox.stored[0] ?? outboxRecord('a'));

      await tickAndSettle();
      release();
      await live;
      await settle();

      expect(attempted()).toEqual(['a']);
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('writes nothing when nothing is pending', async () => {
      await startAndSettle();
      await tickAndSettle();

      expect(logger.info).not.toHaveBeenCalled();
      expect(logger.warn).not.toHaveBeenCalled();
    });

    it('reports the number of refused events only when it changes', async () => {
      const reported = (): unknown[] =>
        logger.warn.mock.calls
          .filter(([message]) => message === REFUSED_REMAIN)
          .map(([, , meta]) => meta);
      store('a');
      refusedByBroker.add('a');
      await startAndSettle();
      await tickAndSettle();
      expect(reported()).toEqual([{ refusedEvents: 1 }]);

      store('b');
      refusedByBroker.add('b');
      await tickAndSettle();
      expect(reported()).toEqual([{ refusedEvents: 1 }, { refusedEvents: 2 }]);

      refusedByBroker.clear();
      await tickAndSettle();
      expect(reported()).toHaveLength(2);
    });

    it('reports no number of refused events for a pass that was stopped', async () => {
      store('a');
      store('b');
      const heldSend = deferred();
      forward
        .mockRejectedValueOnce(new EventRefusedError('a', 'too large'))
        .mockReturnValueOnce(heldSend.promise);
      await startAndSettle();

      const stopping = sweeper.stop();
      heldSend.resolve();
      await stopping;

      expect(attempted()).toEqual(['a', 'b']);
      expect(logger.warn).not.toHaveBeenCalled();
    });
  });
});
