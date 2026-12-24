import type { WatchdogScheduler } from '../../../../../../src/Contexts/shared/application/outbox/index.js';

export class ManualScheduler implements WatchdogScheduler {
  intervalMs: number | undefined;
  private callback: (() => void) | undefined;

  start(intervalMs: number, tick: () => void): void {
    this.intervalMs = intervalMs;
    this.callback = tick;
  }

  stop(): void {
    this.callback = undefined;
  }

  tick(): void {
    this.callback?.();
  }
}

export const settle = (): Promise<void> =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });
