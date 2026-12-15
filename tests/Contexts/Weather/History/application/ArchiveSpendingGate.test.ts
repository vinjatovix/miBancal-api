import { describe, expect, it } from '@jest/globals';

import { ArchiveSpendingGate } from '../../../../../src/Contexts/Weather/History/application/ArchiveSpendingGate.js';
import type {
  ArchiveSpendingEntry,
  ArchiveSpendingRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { FakeClock } from '../__mocks__/FakeClock.js';
import { InMemoryArchiveSpendingRepository } from '../__mocks__/InMemoryArchiveSpendingRepository.js';

const LIMITS = { perMinute: 10, perHour: 30, perDay: 50 };
const NOW = new Date('2026-11-25T12:00:00.000Z');
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const CELL = 'ezjmgt';

class DeferredSpendingRepository implements ArchiveSpendingRepository {
  readonly recorded: ArchiveSpendingEntry[] = [];
  private release: () => void = () => undefined;

  record(entry: ArchiveSpendingEntry): Promise<void> {
    this.recorded.push(entry);
    return new Promise((resolve) => {
      this.release = resolve;
    });
  }

  findSince(): Promise<ArchiveSpendingEntry[]> {
    return Promise.resolve([]);
  }

  releaseRecord(): void {
    this.release();
  }
}

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

const spentAgo = (ms: number, cost: number): ArchiveSpendingEntry => ({
  at: new Date(NOW.getTime() - ms),
  cost,
  cell: 'ezjmgu',
  work: 'firstYear'
});

const buildGate = (
  archiveSpendingRepository: ArchiveSpendingRepository,
  clock: FakeClock = new FakeClock(NOW)
): ArchiveSpendingGate =>
  new ArchiveSpendingGate({
    archiveSpendingRepository,
    clock: clock.now,
    sleep: clock.sleep,
    archiveBudgetLimits: LIMITS
  });

const ledgerWith = async (
  ...entries: ArchiveSpendingEntry[]
): Promise<InMemoryArchiveSpendingRepository> => {
  const ledger = new InMemoryArchiveSpendingRepository();
  for (const entry of entries) {
    await ledger.record(entry);
  }
  return ledger;
};

describe('ArchiveSpendingGate', () => {
  it('counts the spending of the last 24 hours when the run opens', async () => {
    const ledger = await ledgerWith(
      spentAgo(23 * HOUR, 45),
      spentAgo(25 * HOUR, 45)
    );
    const gate = buildGate(ledger);

    await gate.open();

    await expect(
      gate.admit({ cost: 6, cell: CELL, work: 'newDays' })
    ).resolves.toBe('stop');
    await expect(
      gate.admit({ cost: 4, cell: CELL, work: 'newDays' })
    ).resolves.toBe('send');
  });

  it('records the request before answering that it may be sent', async () => {
    const ledger = new DeferredSpendingRepository();
    const gate = buildGate(ledger);
    await gate.open();
    let answered = false;

    const answer = gate
      .admit({ cost: 3, cell: CELL, work: 'extension' })
      .then((decision) => {
        answered = true;
        return decision;
      });
    await flushPromises();

    expect(ledger.recorded).toEqual([
      { at: NOW, cost: 3, cell: CELL, work: 'extension' }
    ]);
    expect(answered).toBe(false);

    ledger.releaseRecord();

    await expect(answer).resolves.toBe('send');
  });

  it('sleeps exactly as long as the minute needs and asks again', async () => {
    const clock = new FakeClock(NOW);
    const ledger = await ledgerWith(spentAgo(50 * SECOND, 8));
    const gate = buildGate(ledger, clock);
    await gate.open();

    const decision = await gate.admit({
      cost: 5,
      cell: CELL,
      work: 'firstYear'
    });

    expect(decision).toBe('send');
    expect(clock.sleeps).toEqual([10 * SECOND]);
    expect(ledger.entries().at(-1)).toEqual({
      at: new Date(NOW.getTime() + 10 * SECOND),
      cost: 5,
      cell: CELL,
      work: 'firstYear'
    });
  });

  it('records nothing when it stops the run', async () => {
    const ledger = await ledgerWith(spentAgo(10 * MINUTE, 28));
    const gate = buildGate(ledger);
    await gate.open();

    const decision = await gate.admit({
      cost: 5,
      cell: CELL,
      work: 'recapture'
    });

    expect(decision).toBe('stop');
    expect(ledger.entries()).toHaveLength(1);
  });

  it('counts the spending of an earlier gate after a restart', async () => {
    const clock = new FakeClock(NOW);
    const ledger = new InMemoryArchiveSpendingRepository();
    const beforeRestart = buildGate(ledger, clock);
    await beforeRestart.open();
    await beforeRestart.admit({ cost: 8, cell: CELL, work: 'firstYear' });

    const afterRestart = buildGate(ledger, clock);
    await afterRestart.open();
    await afterRestart.admit({ cost: 5, cell: CELL, work: 'firstYear' });

    expect(clock.sleeps).toEqual([MINUTE]);
  });

  it('reports the cost spent in the run and what is left of the daily budget', async () => {
    const ledger = await ledgerWith(spentAgo(2 * HOUR, 10));
    const gate = buildGate(ledger);
    await gate.open();

    await gate.admit({ cost: 3, cell: CELL, work: 'newDays' });
    await gate.admit({ cost: 4, cell: CELL, work: 'newDays' });

    expect(gate.spentInRun()).toBe(7);
    expect(gate.remainingToday()).toBe(33);
  });

  it('starts every run with nothing spent in it', async () => {
    const gate = buildGate(new InMemoryArchiveSpendingRepository());
    await gate.open();
    await gate.admit({ cost: 3, cell: CELL, work: 'newDays' });

    await gate.open();

    expect(gate.spentInRun()).toBe(0);
  });
});
