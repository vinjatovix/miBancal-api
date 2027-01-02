import type { Mock, Mocked } from 'vitest';

import { PeriodicTask } from '../../../src/apps/consumerWorker/PeriodicTask.js';
import type { AppLogger } from '../../../src/Contexts/shared/plugins/logger.plugin.js';

type Outcome = { done: number };

const INTERVAL_MS = 60_000;

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

const buildHarness = () => {
  const logger: Mocked<AppLogger> = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  };
  const cancel = vi.fn();
  const scheduleInterval = vi
    .fn<(...args: [() => void, number]) => { cancel: () => void }>()
    .mockReturnValue({ cancel });
  const run = vi.fn<() => Promise<Outcome>>().mockResolvedValue({ done: 1 });
  const task = new PeriodicTask({
    name: 'Cleanup',
    intervalMs: INTERVAL_MS,
    run,
    logger,
    scheduleInterval
  });
  const tick = (): void => {
    const callback = scheduleInterval.mock.calls[0]?.[0];
    if (!callback) throw new TypeError('The task was not scheduled');
    callback();
  };

  return { task, logger, cancel, scheduleInterval, run, tick };
};

const pendingRun = (
  run: Mock<() => Promise<Outcome>>
): { finish: (outcome: Outcome) => void } => {
  let resolveRun: ((outcome: Outcome) => void) | undefined;
  run.mockReturnValueOnce(
    new Promise<Outcome>((resolve) => {
      resolveRun = resolve;
    })
  );

  return {
    finish: (outcome) => {
      resolveRun?.(outcome);
    }
  };
};

describe('PeriodicTask', () => {
  it('schedules the task at its interval without running it at once', () => {
    const { task, scheduleInterval, run, logger } = buildHarness();

    task.start();

    expect(scheduleInterval).toHaveBeenCalledWith(
      expect.any(Function),
      INTERVAL_MS
    );
    expect(run).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      `Cleanup scheduled every ${INTERVAL_MS} ms`
    );
  });

  it('runs the task on every tick and logs its outcome', async () => {
    const { task, tick, run, logger } = buildHarness();
    task.start();

    tick();
    await flushPromises();
    tick();
    await flushPromises();

    expect(run).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith('Cleanup completed', {
      done: 1
    });
  });

  it('skips a tick while the previous run is still in progress', async () => {
    const { task, tick, run, logger } = buildHarness();
    const first = pendingRun(run);
    task.start();

    tick();
    tick();

    expect(run).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      'Cleanup still running; skipping this tick'
    );

    first.finish({ done: 0 });
    await flushPromises();
    tick();

    expect(run).toHaveBeenCalledTimes(2);
  });

  it('logs a failed run without throwing and runs again on the next tick', async () => {
    const { task, tick, run, logger } = buildHarness();
    const failure = new TypeError('storage unavailable');
    run.mockRejectedValueOnce(failure);
    task.start();

    tick();
    await flushPromises();
    tick();
    await flushPromises();

    expect(logger.error).toHaveBeenCalledWith('Cleanup failed', failure);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('cancels the schedule on stop and waits for the run in progress', async () => {
    const { task, tick, run, cancel } = buildHarness();
    const first = pendingRun(run);
    task.start();
    tick();
    let stopped = false;

    const stopping = task.stop().then(() => {
      stopped = true;
    });
    await flushPromises();

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(stopped).toBe(false);

    first.finish({ done: 0 });
    await stopping;

    expect(stopped).toBe(true);
  });

  it('stops at once when it was never started', async () => {
    const { task, cancel } = buildHarness();

    await expect(task.stop()).resolves.toBeUndefined();
    expect(cancel).not.toHaveBeenCalled();
  });
});
