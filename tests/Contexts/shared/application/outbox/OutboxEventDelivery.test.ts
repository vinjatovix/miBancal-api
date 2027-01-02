import type { Mock } from 'vitest';

import {
  EventRefusedError,
  LiveReaderHealth,
  OutboxEventDelivery,
  type OutboxRecord
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import { fakeLogger } from '../../infrastructure/mailer/fakeLogger.js';
import { deferred } from './__fixtures__/deferred.js';
import { DispatchRepositoryFake } from './__fixtures__/dispatchRepositoryFake.js';
import { FakeClock } from './__fixtures__/fakeClock.js';
import { outboxRecord } from './__fixtures__/outboxRecord.js';

const SENT_AT = 5_000;

describe('OutboxEventDelivery', () => {
  let forward: Mock<(...args: [OutboxRecord]) => Promise<void>>;
  let dispatches: DispatchRepositoryFake;
  let logger: ReturnType<typeof fakeLogger>;
  let delivery: OutboxEventDelivery;

  beforeEach(() => {
    forward = vi
      .fn<(...args: [OutboxRecord]) => Promise<void>>()
      .mockResolvedValue();
    dispatches = new DispatchRepositoryFake();
    logger = fakeLogger();
    delivery = new OutboxEventDelivery({
      eventForwarder: { forward },
      outboxDispatchRepository: dispatches,
      clock: { now: () => SENT_AT },
      logger
    });
  });

  const refuse = (
    eventId: string,
    cause = new TypeError('too large')
  ): void => {
    forward.mockRejectedValueOnce(new EventRefusedError(eventId, cause));
  };

  const holdSend = (): { release: () => void; fail: (e: Error) => void } => {
    const { promise, resolve, reject } = deferred();
    forward.mockReturnValueOnce(promise);

    return { release: resolve, fail: reject };
  };

  it('sends a pending event and records its delivery', async () => {
    const record = outboxRecord('event-1');

    await expect(delivery.deliver(record)).resolves.toEqual({
      outcome: 'delivered',
      sendStartedAt: SENT_AT
    });

    expect(forward).toHaveBeenCalledWith(record);
    expect(dispatches.dispatched.get('event-1')).toBeInstanceOf(Date);
    expect(delivery.lastDeliveredAt).toEqual(
      dispatches.dispatched.get('event-1')
    );
    expect(delivery.settledAttempts).toBe(1);
  });

  it('does not send an event that already has a delivery record', async () => {
    dispatches.dispatched.set('event-1', new Date());

    await expect(delivery.deliver(outboxRecord('event-1'))).resolves.toEqual({
      outcome: 'alreadyDelivered'
    });

    expect(forward).not.toHaveBeenCalled();
    expect(delivery.settledAttempts).toBe(0);
  });

  it('leaves a refused event pending and logs its first refusal only', async () => {
    const cause = new TypeError('too large');
    refuse('event-1', cause);
    refuse('event-1', cause);

    const first = await delivery.deliver(outboxRecord('event-1'));
    const second = await delivery.deliver(outboxRecord('event-1'));

    expect([first.outcome, second.outcome]).toEqual(['refused', 'refused']);
    expect(dispatches.dispatched.size).toBe(0);
    expect([...delivery.refusedIds]).toEqual(['event-1']);
    expect(delivery.settledAttempts).toBe(2);
    expect(delivery.lastDeliveredAt).toBeUndefined();
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Outbox event refused by the broker',
      cause,
      { eventId: 'event-1', eventName: 'bed.deleted' }
    );
  });

  it('forgets the refusal of an event that is delivered later', async () => {
    refuse('event-1');
    await delivery.deliver(outboxRecord('event-1'));

    await expect(
      delivery.deliver(outboxRecord('event-1'))
    ).resolves.toMatchObject({ outcome: 'delivered' });

    expect(delivery.refusedIds.size).toBe(0);
  });

  it('forgets the refusal of an event that turns out to be delivered', async () => {
    refuse('event-1');
    await delivery.deliver(outboxRecord('event-1'));
    dispatches.dispatched.set('event-1', new Date());

    await delivery.deliver(outboxRecord('event-1'));

    expect(delivery.refusedIds.size).toBe(0);
  });

  it('rejects and settles nothing when the broker is unavailable', async () => {
    const unavailable = new TypeError('no connection');
    forward.mockRejectedValueOnce(unavailable);

    await expect(delivery.deliver(outboxRecord('event-1'))).rejects.toBe(
      unavailable
    );

    expect(delivery.settledAttempts).toBe(0);
    expect(delivery.refusedIds.size).toBe(0);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('rejects when the delivery cannot be recorded, and sends the event again later', async () => {
    dispatches.markFailure = new TypeError('database unavailable');
    await expect(delivery.deliver(outboxRecord('event-1'))).rejects.toBe(
      dispatches.markFailure
    );
    expect(delivery.settledAttempts).toBe(0);
    dispatches.markFailure = undefined;

    await expect(
      delivery.deliver(outboxRecord('event-1'))
    ).resolves.toMatchObject({ outcome: 'delivered' });

    expect(forward).toHaveBeenCalledTimes(2);
  });

  it('shares one send between two callers and names the one that started it', async () => {
    const { release } = holdSend();
    const starter = delivery.deliver(outboxRecord('event-1'));
    const follower = delivery.deliver(outboxRecord('event-1'));
    release();

    await expect(Promise.all([starter, follower])).resolves.toEqual([
      { outcome: 'delivered', sendStartedAt: SENT_AT },
      { outcome: 'delivered' }
    ]);
    expect(forward).toHaveBeenCalledTimes(1);
    expect(delivery.settledAttempts).toBe(1);
  });

  it('does not make the live reader look silent when it receives the event while the search checks its delivery record', async () => {
    const clock = new FakeClock();
    const health = new LiveReaderHealth({ clock, now: () => 0, marginMs: 0 });
    const shared = new OutboxEventDelivery({
      eventForwarder: { forward },
      outboxDispatchRepository: dispatches,
      clock,
      logger
    });
    const recordCheck = deferred();
    vi.spyOn(dispatches, 'isDispatched').mockReturnValueOnce(
      recordCheck.promise.then(() => false)
    );
    const record = outboxRecord('event-1');
    health.streamOpened();
    health.waitingForEvents();

    const search = shared.deliver(record);
    clock.advance(1);
    health.eventReceived();
    const live = shared.deliver(record);
    clock.advance(1);
    recordCheck.resolve();
    const { sendStartedAt = Number.NaN } = await search;
    await live;
    health.waitingForEvents();
    health.sentBySearch({ storedAt: record.createdAt, sendStartedAt });
    clock.advance(60_000);

    expect(sendStartedAt).not.toBeNaN();
    expect(health.silentForMs()).toBeUndefined();
  });

  it('gives both callers the failure of a shared send, and tries again on the next call', async () => {
    const { fail } = holdSend();
    const unavailable = new TypeError('no connection');
    const both = Promise.allSettled([
      delivery.deliver(outboxRecord('event-1')),
      delivery.deliver(outboxRecord('event-1'))
    ]);
    fail(unavailable);

    await expect(both).resolves.toEqual([
      { status: 'rejected', reason: unavailable },
      { status: 'rejected', reason: unavailable }
    ]);
    await expect(
      delivery.deliver(outboxRecord('event-1'))
    ).resolves.toMatchObject({ outcome: 'delivered' });
  });

  it('does not make an event wait for the send of another one', async () => {
    const { release } = holdSend();
    const slow = delivery.deliver(outboxRecord('event-1'));

    await expect(
      delivery.deliver(outboxRecord('event-2'))
    ).resolves.toMatchObject({ outcome: 'delivered' });

    release();
    await slow;
  });
});
