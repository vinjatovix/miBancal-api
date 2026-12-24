import type { WatchdogClock } from '../../../../../../src/Contexts/shared/application/outbox/index.js';

export class FakeClock implements WatchdogClock {
  private currentMs = 1_000;

  now(): number {
    return this.currentMs;
  }

  advance(ms: number): void {
    this.currentMs += ms;
  }
}
