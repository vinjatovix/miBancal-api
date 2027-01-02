import { getEventListeners } from 'node:events';

import kafkajs from 'kafkajs';

import { CLOSE_LIMIT_MS } from '../../../src/apps/consumerWorker/closeWithin.js';
import { joinWithRetry } from '../../../src/apps/consumerWorker/joinWithRetry.js';
import { createError } from '../../../src/shared/errors/index.js';
import { fakeLogger } from '../../Contexts/shared/infrastructure/mailer/fakeLogger.js';
import { buildControlledWait } from './__fixtures__/controlledWait.js';
import { deferred } from './__fixtures__/deferred.js';

const RETRY_WARNING = 'Kafka unavailable at start; trying again';
const DISCONNECTION_WARNING =
  'Error disconnecting from Kafka between attempts at start';

const kafkaFailure = (): Error => new kafkajs.KafkaJSError('no broker');

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const buildHarness = () => {
  const attempt = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const disconnect = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const wait = vi
    .fn<(...args: [number, AbortSignal]) => Promise<void>>()
    .mockResolvedValue(undefined);
  const logger = fakeLogger();
  const abort = new AbortController();
  const failTimes = (times: number): void => {
    for (let failed = 0; failed < times; failed += 1)
      attempt.mockRejectedValueOnce(kafkaFailure());
  };

  return {
    attempt,
    disconnect,
    wait,
    logger,
    abort,
    failTimes,
    join: (overrides: { wait?: typeof wait } = {}) =>
      joinWithRetry({
        attempt,
        disconnect,
        logger,
        signal: abort.signal,
        wait,
        ...overrides
      })
  };
};

describe('joinWithRetry', () => {
  it('waits nothing and warns of nothing when the first attempt joins', async () => {
    const { join, attempt, disconnect, wait, logger } = buildHarness();

    await expect(join()).resolves.toBe('joined');

    expect(attempt).toHaveBeenCalledTimes(1);
    expect(disconnect).not.toHaveBeenCalled();
    expect(wait).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('doubles the wait from 5 to 60 seconds and logs each failed attempt', async () => {
    const { join, failTimes, wait, logger } = buildHarness();
    failTimes(6);

    await expect(join()).resolves.toBe('joined');

    const waits = [5_000, 10_000, 20_000, 40_000, 60_000, 60_000];
    expect(wait.mock.calls.map(([delayMs]) => delayMs)).toEqual(waits);
    expect(logger.warn.mock.calls).toEqual(
      waits.map((waitMs, index) => [
        RETRY_WARNING,
        expect.any(kafkajs.KafkaJSError) as unknown,
        { attempt: index + 1, waitMs }
      ])
    );
  });

  it('keeps trying through an outage of more than 12 hours, and leaves no listener on the signal', async () => {
    const { join, failTimes, attempt, abort } = buildHarness();
    failTimes(720);

    await expect(join()).resolves.toBe('joined');

    expect(attempt).toHaveBeenCalledTimes(721);
    expect(getEventListeners(abort.signal, 'abort')).toHaveLength(0);
  });

  it('tries again when a kafkajs error is only in the chain of causes', async () => {
    const { join, attempt } = buildHarness();
    attempt.mockRejectedValueOnce(
      new TypeError('outer', {
        cause: new RangeError('middle', { cause: kafkaFailure() })
      })
    );

    await expect(join()).resolves.toBe('joined');

    expect(attempt).toHaveBeenCalledTimes(2);
  });

  const circularFailure = (): Error => {
    const failure = createError.test('circular');
    failure.cause = new TypeError('inner', { cause: failure });
    return failure;
  };

  it.each([
    ['another error', createError.test('wrong configuration')],
    ['a chain of causes that repeats itself', circularFailure()],
    ['a value that is not an error', 'broken']
  ])('throws %s at once', async (_case, failure) => {
    const { join, attempt, disconnect, wait, logger } = buildHarness();
    attempt.mockRejectedValueOnce(failure);

    await expect(join()).rejects.toBe(failure);

    expect(attempt).toHaveBeenCalledTimes(1);
    expect(disconnect).not.toHaveBeenCalled();
    expect(wait).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('disconnects before the wait and the next attempt', async () => {
    const { join, failTimes, attempt, disconnect, wait } = buildHarness();
    failTimes(1);

    await join();

    const [disconnected] = disconnect.mock.invocationCallOrder;
    const [waited] = wait.mock.invocationCallOrder;
    expect(disconnected).toBeLessThan(waited ?? 0);
    expect(waited).toBeLessThan(attempt.mock.invocationCallOrder[1] ?? 0);
  });

  it('logs a failed disconnection and tries again', async () => {
    const { join, failTimes, attempt, disconnect, logger } = buildHarness();
    const failure = createError.test('cannot disconnect');
    failTimes(1);
    disconnect.mockRejectedValueOnce(failure);

    await expect(join()).resolves.toBe('joined');

    expect(logger.warn).toHaveBeenLastCalledWith(
      DISCONNECTION_WARNING,
      failure
    );
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it('stops waiting for a disconnection after 15 seconds and tries again', async () => {
    vi.useFakeTimers();
    try {
      const { join, failTimes, attempt, disconnect, logger } = buildHarness();
      failTimes(1);
      disconnect.mockReturnValueOnce(deferred().promise);
      const outcome = join();

      await vi.advanceTimersByTimeAsync(CLOSE_LIMIT_MS - 1);
      expect(attempt).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);

      await expect(outcome).resolves.toBe('joined');
      expect(logger.warn).toHaveBeenLastCalledWith(
        DISCONNECTION_WARNING,
        expect.objectContaining({ name: 'InternalServerError' })
      );
      expect(attempt).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  describe('when the start is aborted', () => {
    it('tries nothing if it was aborted before', async () => {
      const { join, abort, attempt } = buildHarness();
      abort.abort();

      await expect(join()).resolves.toBe('aborted');

      expect(attempt).not.toHaveBeenCalled();
    });

    it('ends the wait at once, with no more attempts', async () => {
      const { join, abort, failTimes, attempt } = buildHarness();
      const { wait } = buildControlledWait();
      failTimes(1);
      const outcome = join({ wait });
      await flushPromises();
      expect(wait).toHaveBeenCalledTimes(1);

      abort.abort();

      await expect(outcome).resolves.toBe('aborted');
      expect(attempt).toHaveBeenCalledTimes(1);
    });

    it('does not wait for a disconnection in progress', async () => {
      const { join, abort, failTimes, attempt, disconnect, wait } =
        buildHarness();
      const disconnection = deferred();
      failTimes(1);
      disconnect.mockReturnValueOnce(disconnection.promise);
      const outcome = join();
      await flushPromises();

      abort.abort();

      await expect(outcome).resolves.toBe('aborted');
      expect(wait).not.toHaveBeenCalled();
      expect(attempt).toHaveBeenCalledTimes(1);
      disconnection.resolve();
    });

    it('does not wait for the attempt in progress, and ignores its late failure', async () => {
      const { join, abort, attempt, logger } = buildHarness();
      const slowAttempt = deferred();
      attempt.mockReturnValueOnce(slowAttempt.promise);
      const outcome = join();

      abort.abort();
      await expect(outcome).resolves.toBe('aborted');
      slowAttempt.reject(kafkaFailure());
      await flushPromises();

      expect(logger.warn).not.toHaveBeenCalled();
      expect(attempt).toHaveBeenCalledTimes(1);
    });
  });
});
