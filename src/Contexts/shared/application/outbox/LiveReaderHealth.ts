import type { WatchdogClock } from './WatchdogClock.js';

export type LiveReaderHealthDependencies = {
  clock: WatchdogClock;
  now: () => number;
  /** A stream younger than this can miss an event without being broken. */
  marginMs: number;
};

export type SearchSend = {
  storedAt: Date;
  sendStartedAt: number;
};

/**
 * A change stream can die without an error. A working one delivers every
 * insert, also one that the search sent first, so an event sent by the search
 * that the live reader never receives proves that the stream is dead.
 */
export class LiveReaderHealth {
  private readonly clock: WatchdogClock;
  private readonly now: () => number;
  private readonly marginMs: number;

  private openedAt: number | undefined;
  private waitingSince: number | undefined;
  private lastReceiptAt: number | undefined;
  private missedSince: number | undefined;

  constructor({ clock, now, marginMs }: LiveReaderHealthDependencies) {
    this.clock = clock;
    this.now = now;
    this.marginMs = marginMs;
  }

  streamOpened(): void {
    this.openedAt = this.now();
    this.waitingSince = undefined;
    this.missedSince = undefined;
  }

  streamClosed(): void {
    this.openedAt = undefined;
    this.waitingSince = undefined;
    this.missedSince = undefined;
  }

  waitingForEvents(): void {
    this.waitingSince = this.clock.now();
  }

  eventReceived(): void {
    this.lastReceiptAt = this.clock.now();
    this.waitingSince = undefined;
    this.missedSince = undefined;
  }

  sentBySearch({ storedAt, sendStartedAt }: SearchSend): void {
    if (!this.shouldHaveReceived(storedAt)) return;
    // The live reader can receive the event while the search is still sending it.
    if (this.lastReceiptAt !== undefined && this.lastReceiptAt >= sendStartedAt)
      return;

    this.missedSince ??= sendStartedAt;
  }

  silentForMs(): number | undefined {
    if (this.missedSince === undefined || this.waitingSince === undefined)
      return undefined;

    // A note can be older than the wait: the live reader was busy until then.
    return this.clock.now() - Math.max(this.missedSince, this.waitingSince);
  }

  private shouldHaveReceived(storedAt: Date): boolean {
    return (
      this.openedAt !== undefined &&
      storedAt.getTime() >= this.openedAt + this.marginMs
    );
  }
}
