import type { AbortableWait } from '../../../../src/apps/consumerWorker/abortableWait.js';

export type ControlledWait = {
  wait: jest.Mock<Promise<void>, Parameters<AbortableWait>>;
  end: () => void;
  delays: () => number[];
};

/** A wait that lasts until the test ends it or its signal aborts. */
export const buildControlledWait = (): ControlledWait => {
  let endCurrent: () => void = () => undefined;
  const wait = jest.fn<Promise<void>, Parameters<AbortableWait>>(
    (_delayMs, signal) =>
      new Promise<void>((resolve) => {
        endCurrent = resolve;
        signal.addEventListener('abort', () => resolve(), { once: true });
      })
  );

  return {
    wait,
    end: () => endCurrent(),
    delays: () => wait.mock.calls.map(([delayMs]) => delayMs)
  };
};
