import type {
  OutboxTailer,
  OutboxTailerStatus,
  OverdueQuery
} from '../../../../../src/Contexts/shared/application/outbox/index.js';
import { OutboxWatchdog } from '../../../../../src/Contexts/shared/application/outbox/index.js';
import { fakeLogger } from '../../infrastructure/mailer/fakeLogger.js';
import { deferred } from './__fixtures__/deferred.js';
import { FakeClock } from './__fixtures__/fakeClock.js';
import { ManualScheduler, settle } from './__fixtures__/manualScheduler.js';

const NOW = Date.parse('2026-12-24T12:00:00.000Z');
const LAST_ID = '01932f30-0000-7000-8000-000000000001';
const CONFIG = {
  intervalMs: 5_000,
  stallTimeoutMs: 30_000,
  overdueAfterMs: 40_000,
  discardTimeoutMs: 20
};

const createHarness = () => {
  const clock = new FakeClock();
  const scheduler = new ManualScheduler();
  const logger = fakeLogger();
  const exit = vi.fn<(...args: [number]) => void>();
  const hasOverdue = vi
    .fn<(...args: [OverdueQuery]) => Promise<boolean>>()
    .mockResolvedValue(true);
  const status: { current: OutboxTailerStatus } = {
    current: { running: true, lastForwardedId: LAST_ID }
  };
  const discardUnprovenPosition = vi
    .fn<() => Promise<void>>()
    .mockResolvedValue(undefined);
  const tailer: OutboxTailer = {
    start: () => Promise.resolve(),
    stop: () => Promise.resolve(),
    status: () => status.current,
    discardUnprovenPosition
  };
  const delivery = {
    settledAttempts: 7,
    refusedIds: new Set<string>(),
    lastDeliveredAt: new Date(NOW - 50_000)
  };
  const reader: { silentForMs: number | undefined } = {
    silentForMs: undefined
  };
  const watchdog = new OutboxWatchdog({
    tailer,
    pendingOutboxReader: { hasOverdue },
    delivery,
    liveReaderHealth: { silentForMs: () => reader.silentForMs },
    clock,
    now: () => NOW,
    scheduler,
    logger,
    exit,
    config: CONFIG
  });

  const check = async (): Promise<void> => {
    scheduler.tick();
    await settle();
  };
  const checkFor = async (ms: number, onCheck = () => undefined as void) => {
    for (let passed = 0; passed < ms; passed += CONFIG.intervalMs) {
      clock.advance(CONFIG.intervalMs);
      onCheck();
      await check();
    }
  };

  return {
    watchdog,
    clock,
    scheduler,
    logger,
    exit,
    hasOverdue,
    status,
    delivery,
    reader,
    discardUnprovenPosition,
    check,
    checkFor
  };
};

describe('OutboxWatchdog', () => {
  describe('stalled sends', () => {
    it('exits with code 1 when no send settles past the stall timeout while an event is overdue', async () => {
      const { watchdog, check, checkFor, exit, logger } = createHarness();
      watchdog.start();
      await check();

      await checkFor(CONFIG.stallTimeoutMs);
      expect(exit).not.toHaveBeenCalled();
      await checkFor(CONFIG.intervalMs);

      expect(exit.mock.calls).toEqual([[1]]);
      expect(logger.error).toHaveBeenCalledWith(
        'Outbox worker forwarding stalled with pending work',
        undefined,
        {
          elapsedMs: 35_000,
          stallTimeoutMs: CONFIG.stallTimeoutMs,
          lastForwardedId: LAST_ID,
          lastDeliveredAt: '2026-12-24T11:59:10.000Z'
        }
      );
    });

    it('asks for events that the search should already have sent, except the refused ones', async () => {
      const { watchdog, check, delivery, hasOverdue } = createHarness();
      delivery.refusedIds.add('refused');
      watchdog.start();

      await check();

      expect(hasOverdue).toHaveBeenCalledWith({
        storedBefore: new Date(NOW - CONFIG.overdueAfterMs),
        exceptIds: ['refused']
      });
    });

    it('does not exit while a long backlog is being delivered', async () => {
      const { watchdog, checkFor, exit, delivery } = createHarness();
      watchdog.start();

      await checkFor(5 * CONFIG.stallTimeoutMs, () => {
        delivery.settledAttempts += 1;
      });

      expect(exit).not.toHaveBeenCalled();
    });

    it('does not exit while nothing is overdue', async () => {
      const { watchdog, checkFor, exit, logger, hasOverdue } = createHarness();
      hasOverdue.mockResolvedValue(false);
      watchdog.start();

      await checkFor(5 * CONFIG.stallTimeoutMs);

      expect(exit).not.toHaveBeenCalled();
      expect(logger.error).not.toHaveBeenCalled();
    });

    it('gives the whole timeout to an event that becomes overdue after a long idle time', async () => {
      const { watchdog, check, checkFor, exit, hasOverdue } = createHarness();
      hasOverdue.mockResolvedValue(false);
      watchdog.start();
      await checkFor(120_000);

      hasOverdue.mockResolvedValue(true);
      await check();
      await checkFor(CONFIG.stallTimeoutMs);
      expect(exit).not.toHaveBeenCalled();

      await checkFor(CONFIG.intervalMs);
      expect(exit).toHaveBeenCalledTimes(1);
    });

    it('starts no second check while one is in progress', async () => {
      const { watchdog, scheduler, hasOverdue } = createHarness();
      hasOverdue.mockReturnValue(new Promise(() => undefined));
      watchdog.start();

      scheduler.tick();
      scheduler.tick();
      await settle();

      expect(hasOverdue).toHaveBeenCalledTimes(1);
    });

    it('warns when a check fails, and neither exits for it nor forgets the stall', async () => {
      const { watchdog, check, checkFor, exit, logger, hasOverdue } =
        createHarness();
      const failure = new TypeError('no primary');
      watchdog.start();
      await check();
      await checkFor(CONFIG.stallTimeoutMs);

      hasOverdue.mockRejectedValueOnce(failure);
      await checkFor(CONFIG.intervalMs);
      expect(logger.warn).toHaveBeenCalledWith(
        'Outbox watchdog pending work check failed',
        failure
      );
      expect(exit).not.toHaveBeenCalled();

      await checkFor(CONFIG.intervalMs);
      expect(exit).toHaveBeenCalledTimes(1);
    });
  });

  describe('silent live reader', () => {
    it('exits with code 1 past the stall timeout, with nothing overdue', async () => {
      const { watchdog, check, exit, logger, hasOverdue, reader } =
        createHarness();
      hasOverdue.mockResolvedValue(false);
      watchdog.start();

      reader.silentForMs = CONFIG.stallTimeoutMs;
      await check();
      expect(exit).not.toHaveBeenCalled();
      reader.silentForMs = CONFIG.stallTimeoutMs + 1;
      await check();

      expect(exit.mock.calls).toEqual([[1]]);
      expect(logger.error).toHaveBeenCalledWith(
        'Outbox live reader stopped receiving events',
        undefined,
        {
          silentForMs: CONFIG.stallTimeoutMs + 1,
          stallTimeoutMs: CONFIG.stallTimeoutMs,
          lastForwardedId: LAST_ID
        }
      );
    });

    const silentHarness = () => {
      const harness = createHarness();
      harness.reader.silentForMs = CONFIG.stallTimeoutMs + 1;
      harness.watchdog.start();
      return harness;
    };

    it('discards a position that never gave an event before it exits', async () => {
      const { check, exit, discardUnprovenPosition } = silentHarness();
      const discarded = deferred();
      discardUnprovenPosition.mockReturnValue(discarded.promise);

      await check();
      expect(discardUnprovenPosition).toHaveBeenCalledTimes(1);
      expect(exit).not.toHaveBeenCalled();
      discarded.resolve();
      await settle();

      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('exits after a limit when the discard never ends', async () => {
      const { check, exit, discardUnprovenPosition } = silentHarness();
      discardUnprovenPosition.mockReturnValue(new Promise(() => undefined));

      await check();
      expect(exit).not.toHaveBeenCalled();
      await new Promise((resolve) => {
        setTimeout(resolve, 3 * CONFIG.discardTimeoutMs);
      });

      expect(exit.mock.calls).toEqual([[1]]);
    });

    it('exits when the discard fails', async () => {
      const { check, exit, discardUnprovenPosition } = silentHarness();
      discardUnprovenPosition.mockRejectedValue(new TypeError('no primary'));

      await check();

      expect(exit.mock.calls).toEqual([[1]]);
    });
  });

  it('keeps the position in the exits that are not for silence', async () => {
    const { watchdog, check, checkFor, exit, status, discardUnprovenPosition } =
      createHarness();
    watchdog.start();
    await check();
    await checkFor(CONFIG.stallTimeoutMs + CONFIG.intervalMs);
    status.current = { running: false };
    await check();

    expect(exit).toHaveBeenCalledTimes(2);
    expect(discardUnprovenPosition).not.toHaveBeenCalled();
  });

  describe('stopped live reader and shutdown', () => {
    it('exits with code 1 when the live reader stopped on its own', async () => {
      const { watchdog, check, exit, logger, status } = createHarness();
      status.current = { running: false, lastForwardedId: LAST_ID };
      watchdog.start();

      await check();

      expect(exit.mock.calls).toEqual([[1]]);
      expect(logger.error).toHaveBeenCalledWith(
        'Outbox worker tailer stopped unexpectedly',
        undefined,
        {
          running: false,
          lastForwardedId: LAST_ID,
          lastDeliveredAt: '2026-12-24T11:59:10.000Z'
        }
      );
    });

    it('does not exit after it is stopped', async () => {
      const { watchdog, check, exit, status } = createHarness();
      status.current = { running: false };
      watchdog.start();

      watchdog.stop();
      await check();

      expect(exit).not.toHaveBeenCalled();
    });

    it('does not exit when it is stopped during a check', async () => {
      const { watchdog, clock, check, exit, hasOverdue } = createHarness();
      watchdog.start();
      await check();
      clock.advance(CONFIG.stallTimeoutMs + 1);
      const answer = deferred();
      hasOverdue.mockReturnValue(answer.promise.then(() => true));
      await check();

      watchdog.stop();
      answer.resolve();
      await settle();

      expect(exit).not.toHaveBeenCalled();
    });
  });
});
