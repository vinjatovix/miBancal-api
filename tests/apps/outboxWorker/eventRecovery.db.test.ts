import type { ResumeToken } from 'mongodb';

import {
  failingAtFirst,
  missing,
  OutboxWorkerHarness,
  sleep
} from './__fixtures__/outboxWorkerHarness.js';

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const ABOVE_EVERY_ID = 'ffffffff-ffff-7fff-bfff-ffffffffffff';
const BELOW_EVERY_ID = '00000000-0000-7000-8000-000000000000';

describe('recovery of pending outbox events (real database and broker)', () => {
  let worker: OutboxWorkerHarness;

  beforeAll(async () => {
    worker = await OutboxWorkerHarness.create('event-recovery');
  });

  beforeEach(async () => {
    await worker.reset();
  });

  afterEach(async () => {
    await worker.stop();
  });

  afterAll(async () => {
    await worker.close();
  });

  const currentPosition = async (): Promise<ResumeToken> => {
    const stream = worker.outbox.watch();
    await stream.tryNext();
    const position = stream.resumeToken;
    await stream.close();

    return position;
  };

  const storedMinutesAgo = (minutes: number): Date =>
    new Date(Date.now() - minutes * 60_000);

  it('sends an event with an id below the last one sent when the saved position is gone', async () => {
    await worker.saveProgress({
      resumeToken: await currentPosition(),
      lastForwardedId: ABOVE_EVERY_ID
    });
    const pending = await worker.store({ createdAt: storedMinutesAgo(1) });

    worker.start({ watch: failingAtFirst });

    await worker.untilRecorded(pending);
    await worker.untilSent(pending);
    expect(worker.copies(pending)).toEqual([1]);
  });

  it('sends what was stored after a recovery that no live event followed', async () => {
    await worker.saveProgress({
      resumeToken: await currentPosition(),
      lastForwardedId: BELOW_EVERY_ID
    });
    const first = await worker.store({ createdAt: storedMinutesAgo(1) });
    worker.start({ watch: failingAtFirst });
    await worker.untilRecorded(first);
    await worker.stop();
    const later = [
      await worker.store({ createdAt: storedMinutesAgo(1) }),
      await worker.store({ createdAt: storedMinutesAgo(1) })
    ];

    worker.start();

    await worker.untilRecorded(...later);
    await worker.untilSent(first, ...later);
    expect(worker.copies(first, ...later)).toEqual([1, 1, 1]);
  });

  it('sends the pending events when no progress was ever saved', async () => {
    const pending = [
      await worker.store({ createdAt: storedMinutesAgo(2) }),
      await worker.store({ createdAt: storedMinutesAgo(1) })
    ];

    worker.start();

    await worker.untilRecorded(...pending);
    await worker.untilSent(...pending);
    expect(worker.copies(...pending)).toEqual([1, 1]);
  });

  it('sends both events of two overlapping transactions when the lower id commits last', async () => {
    const lower = worker.eventDocument();
    const higher = worker.eventDocument();
    expect(lower._id < higher._id).toBe(true);
    const session = worker.context.client.startSession();

    try {
      session.startTransaction();
      await worker.outbox.insertOne(lower, { session });
      worker.start();
      await worker.liveReaderReady();
      await worker.outbox.insertOne(higher);
      await worker.untilRecorded(higher._id);
      await worker.stop();
      await session.commitTransaction();
    } finally {
      await session.endSession();
    }

    worker.start({ watch: failingAtFirst });

    await worker.untilSent(lower._id, higher._id);
    await worker.untilRecorded(lower._id);
  });

  it('loses no event across a dropped connection and a lost position', async () => {
    const backlog = await worker.store({ createdAt: storedMinutesAgo(1) });
    const failures = [6, 286];

    worker.start({
      watch: (real) =>
        failures.reduceRight((next, code) => failingAtFirst(next, code), real)
    });
    await worker.untilRecorded(backlog);
    const live = await worker.liveReaderReady();

    expect(worker.copies(backlog, live)).toEqual([1, 1]);
  });

  it('sends an event that the live reader skipped while the worker runs without a failure', async () => {
    const skipped = worker.eventDocument();
    worker.start({ watch: missing(skipped._id) });
    await worker.liveReaderReady();

    await worker.outbox.insertOne({ ...skipped, createdAt: new Date() });

    await worker.untilRecorded(skipped._id);
    await worker.untilSent(skipped._id);
    expect(worker.logger.warn).toHaveBeenCalledWith(
      'Outbox search delivered events the live reader had not sent',
      undefined,
      expect.objectContaining({ events: 1 })
    );
  });

  it('sends an event that has been pending for more than 14 days', async () => {
    const old = await worker.store({
      createdAt: storedMinutesAgo(15 * 24 * 60)
    });

    worker.start();

    await worker.untilRecorded(old);
    await worker.untilSent(old);
    expect(worker.copies(old)).toEqual([1]);
  });

  it('sends neither a delivered event nor one whose transaction rolled back', async () => {
    const delivered = await worker.store({
      createdAt: storedMinutesAgo(1),
      processedAt: storedMinutesAgo(1)
    });
    const rolledBack = worker.eventDocument();
    const session = worker.context.client.startSession();
    try {
      session.startTransaction();
      await worker.outbox.insertOne(rolledBack, { session });
      await session.abortTransaction();
    } finally {
      await session.endSession();
    }
    const pending = await worker.store({ createdAt: storedMinutesAgo(1) });

    worker.start();
    await worker.untilSent(pending);
    await worker.liveReaderReady();

    expect(worker.copies(delivered, rolledBack._id)).toEqual([0, 0]);
  });

  it('sends each event once in normal operation', async () => {
    worker.start();
    await worker.liveReaderReady();
    worker.logger.warn.mockClear();
    const ids: string[] = [];
    for (let stored = 0; stored < 20; stored += 1) {
      ids.push(await worker.store());
      await sleep(50);
    }

    await worker.untilRecorded(...ids);
    await sleep(1_000);

    expect(worker.copies(...ids)).toEqual(ids.map(() => 1));
    expect(worker.logger.warn).not.toHaveBeenCalled();
  });

  it('sends the other events when the broker refuses one, which stays pending', async () => {
    worker.start();
    await worker.liveReaderReady();
    const refused = await worker.store({
      payload: { notes: 'x'.repeat(2 * 1024 * 1024) }
    });
    const others = [await worker.store(), await worker.store()];

    await worker.untilRecorded(...others);
    await worker.untilSent(...others);
    await sleep(1_000);

    const stored = await worker.outbox.findOne({ _id: refused });
    expect(stored).not.toHaveProperty('processedAt');
    expect(worker.copies(refused)).toEqual([0]);
    expect(
      worker.logger.error.mock.calls.filter(
        ([message]) => message === 'Outbox event refused by the broker'
      )
    ).toEqual([
      [
        'Outbox event refused by the broker',
        expect.anything(),
        { eventId: refused, eventName: 'bed.deleted' }
      ]
    ]);
  });
});
