export type ArchiveBudgetLimits = {
  perMinute: number;
  perHour: number;
  perDay: number;
};

export type ArchiveBudgetDecision =
  { kind: 'send' } | { kind: 'wait'; ms: number } | { kind: 'stop' };

export type ArchiveBudgetEntry = {
  at: Date;
  cost: number;
};

export type ArchiveBudgetWindow = 'minute' | 'hour' | 'day';

const WINDOW_MS: Readonly<Record<ArchiveBudgetWindow, number>> = {
  minute: 60_000,
  hour: 3_600_000,
  day: 86_400_000
};

export const ARCHIVE_BUDGET_LOOKBACK_MS = WINDOW_MS.day;

const SEND: ArchiveBudgetDecision = { kind: 'send' };
const STOP: ArchiveBudgetDecision = { kind: 'stop' };

export class ArchiveBudget {
  private readonly limits: ArchiveBudgetLimits;
  private readonly entries: ArchiveBudgetEntry[];

  constructor(
    limits: ArchiveBudgetLimits,
    entries: ReadonlyArray<ArchiveBudgetEntry> = []
  ) {
    this.limits = limits;
    this.entries = [...entries].sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  decide(cost: number, now: Date): ArchiveBudgetDecision {
    if (this.exceedsLongWindows(cost, now) || cost > this.limits.perMinute) {
      return STOP;
    }
    if (this.fits('minute', this.limits.perMinute, cost, now)) {
      return SEND;
    }
    return { kind: 'wait', ms: this.msUntilMinuteFits(cost, now) };
  }

  record(entry: ArchiveBudgetEntry): void {
    this.entries.push({ at: entry.at, cost: entry.cost });
  }

  spent(window: ArchiveBudgetWindow, now: Date): number {
    return this.inWindow(window, now).reduce((sum, { cost }) => sum + cost, 0);
  }

  remainingToday(now: Date): number {
    return this.limits.perDay - this.spent('day', now);
  }

  private exceedsLongWindows(cost: number, now: Date): boolean {
    return (
      !this.fits('hour', this.limits.perHour, cost, now) ||
      !this.fits('day', this.limits.perDay, cost, now)
    );
  }

  private fits(
    window: ArchiveBudgetWindow,
    limit: number,
    cost: number,
    now: Date
  ): boolean {
    return this.spent(window, now) + cost <= limit;
  }

  private inWindow(
    window: ArchiveBudgetWindow,
    now: Date
  ): ArchiveBudgetEntry[] {
    const length = WINDOW_MS[window];
    return this.entries.filter(
      ({ at }) => now.getTime() - at.getTime() < length
    );
  }

  private msUntilMinuteFits(cost: number, now: Date): number {
    const inMinute = this.inWindow('minute', now);
    let stillCounted = this.spent('minute', now);
    for (const entry of inMinute) {
      stillCounted -= entry.cost;
      if (stillCounted + cost <= this.limits.perMinute) {
        return entry.at.getTime() + WINDOW_MS.minute - now.getTime();
      }
    }
    return WINDOW_MS.minute;
  }
}
