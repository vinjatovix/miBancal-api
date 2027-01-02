import { asValue } from 'awilix';

import {
  EventRefusedError,
  type OutboxRecord
} from '../../../src/Contexts/shared/application/outbox/index.js';
import {
  deferred,
  type Deferred
} from '../../Contexts/shared/application/outbox/__fixtures__/deferred.js';
import {
  OutboxWorkerHarness,
  receivingLate,
  receivingNothing,
  sleep
} from './__fixtures__/outboxWorkerHarness.js';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const ABOVE_EVERY_ID = 'ffffffff-ffff-7fff-bfff-ffffffffffff';
const STALL_TIMEOUT_MS = 500;
const SHORT_TIMES = {
  watchdog: { intervalMs: 50, stallTimeoutMs: STALL_TIMEOUT_MS }
};
const FAST_SEARCH = {
  ...SHORT_TIMES,
  OUTBOX_WORKER_SWEEP_INTERVAL_MS: 100,
  OUTBOX_WORKER_SWEEP_MARGIN_MS: 200
};
// The first read of a stream without events takes one second.
const STREAM_OPEN_FOR_THE_MARGIN_MS =
  1_500 + FAST_SEARCH.OUTBOX_WORKER_SWEEP_MARGIN_MS;
const SILENT = 'Outbox live reader stopped receiving events';
const SENT_BY_SEARCH =
  'Outbox search delivered events the live reader had not sent';
const STALLED = 'Outbox worker forwarding stalled with pending work';

describe('restart of a stalled outbox worker (real database and broker)', () => {
  let worker: OutboxWorkerHarness;
  let unfinishedSend: Deferred | undefined;

  beforeAll(async () => {
    worker = await OutboxWorkerHarness.create('stalled-delivery');
  });

  beforeEach(async () => {
    await worker.reset();
  });

  afterEach(async () => {
    unfinishedSend?.resolve();
    unfinishedSend = undefined;
    await worker.stop();
  });

  afterAll(async () => {
    await worker.close();
  });

  const loggedErrors = (): unknown[] =>
    worker.logger.error.mock.calls.map(([message]) => message as unknown);

  it('exits when it sends nothing while an event below the last id sent is pending', async () => {
    const held = deferred();
    unfinishedSend = held;
    await worker.store({ createdAt: new Date(Date.now() - 60_000) });
    await worker.saveProgress({ lastForwardedId: ABOVE_EVERY_ID });

    worker.start({
      config: SHORT_TIMES,
      customize: (container) => {
        container.register({
          eventForwarder: asValue({ forward: () => held.promise })
        });
      }
    });

    await worker.until(
      () => worker.exit.mock.calls.length > 0,
      'the worker to exit',
      10_000
    );
    expect(worker.exit).toHaveBeenCalledWith(1);
    expect(loggedErrors()).toContain(STALLED);
  });

  it('exits when the live stream delivers nothing, after the search sent the event', async () => {
    worker.start({ config: FAST_SEARCH, watch: receivingNothing });
    await sleep(STREAM_OPEN_FOR_THE_MARGIN_MS);
    const missed = await worker.store();

    await worker.until(
      () => worker.exit.mock.calls.length > 0,
      'the worker to exit'
    );

    expect(loggedErrors()).toContain(SILENT);
    await worker.untilSent(missed);
    expect(worker.copies(missed)).toEqual([1]);
  });

  it('does not exit when a working stream receives an event after the search sent it', async () => {
    const stallTimeoutMs = 2 * STALL_TIMEOUT_MS;
    worker.start({
      config: { ...FAST_SEARCH, watchdog: { intervalMs: 50, stallTimeoutMs } },
      watch: receivingLate(STALL_TIMEOUT_MS)
    });
    await sleep(STREAM_OPEN_FOR_THE_MARGIN_MS);
    const late = await worker.store({
      createdAt: new Date(
        Date.now() - 2 * FAST_SEARCH.OUTBOX_WORKER_SWEEP_MARGIN_MS
      )
    });

    await worker.untilRecorded(late);
    await sleep(3 * stallTimeoutMs);

    expect(worker.logger.warn).toHaveBeenCalledWith(
      SENT_BY_SEARCH,
      undefined,
      expect.objectContaining({ events: 1 })
    );
    expect(worker.exit).not.toHaveBeenCalled();
  });

  it('does not exit for a refused event, neither while it is the only one pending nor when a later pass delivers it', async () => {
    let refuses = true;
    worker.start({
      config: FAST_SEARCH,
      customize: (container) => {
        container.register({
          eventForwarder: asValue({
            forward: ({ eventId }: OutboxRecord) =>
              refuses
                ? Promise.reject(new EventRefusedError(eventId, 'too large'))
                : Promise.resolve()
          })
        });
      }
    });
    await sleep(STREAM_OPEN_FOR_THE_MARGIN_MS);
    const refused = await worker.store();

    await sleep(5 * STALL_TIMEOUT_MS);
    expect(loggedErrors()).toEqual(['Outbox event refused by the broker']);
    expect(worker.exit).not.toHaveBeenCalled();
    refuses = false;
    await worker.untilRecorded(refused);
    await sleep(5 * STALL_TIMEOUT_MS);

    expect(worker.exit).not.toHaveBeenCalled();
  });

  it('does not exit with an empty outbox during five stall timeouts', async () => {
    worker.start({ config: FAST_SEARCH });

    await sleep(5 * STALL_TIMEOUT_MS + 1_000);

    expect(worker.exit).not.toHaveBeenCalled();
  });
});
