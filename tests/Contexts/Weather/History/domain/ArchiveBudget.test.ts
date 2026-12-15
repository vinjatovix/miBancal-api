import { describe, expect, it } from '@jest/globals';

import {
  ArchiveBudget,
  type ArchiveBudgetEntry
} from '../../../../../src/Contexts/Weather/History/domain/index.js';

const LIMITS = { perMinute: 10, perHour: 30, perDay: 50 };
const NOW = new Date('2026-11-25T12:00:00.000Z');

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const spentAgo = (ms: number, cost: number): ArchiveBudgetEntry => ({
  at: new Date(NOW.getTime() - ms),
  cost
});

const budgetWith = (...entries: ArchiveBudgetEntry[]): ArchiveBudget =>
  new ArchiveBudget(LIMITS, entries);

describe('ArchiveBudget', () => {
  it('sends when every window has room', () => {
    expect(budgetWith().decide(5, NOW)).toEqual({ kind: 'send' });
  });

  it('waits until the oldest entry of the minute leaves it when only the minute is short', () => {
    const budget = budgetWith(
      spentAgo(50 * SECOND, 4),
      spentAgo(30 * SECOND, 4)
    );

    expect(budget.decide(5, NOW)).toEqual({ kind: 'wait', ms: 10 * SECOND });
  });

  it('waits until enough of the minute has left it to fit the cost', () => {
    const budget = budgetWith(
      spentAgo(50 * SECOND, 2),
      spentAgo(40 * SECOND, 2),
      spentAgo(30 * SECOND, 5)
    );

    expect(budget.decide(6, NOW)).toEqual({ kind: 'wait', ms: 30 * SECOND });
  });

  it('stops when the hour is short', () => {
    const budget = budgetWith(spentAgo(10 * MINUTE, 28));

    expect(budget.decide(5, NOW)).toEqual({ kind: 'stop' });
  });

  it('stops when the day is short', () => {
    const budget = budgetWith(spentAgo(2 * HOUR, 48));

    expect(budget.decide(5, NOW)).toEqual({ kind: 'stop' });
  });

  it('stops when the minute and the hour are short at the same time', () => {
    const budget = budgetWith(
      spentAgo(30 * SECOND, 8),
      spentAgo(10 * MINUTE, 20)
    );

    expect(budget.decide(5, NOW)).toEqual({ kind: 'stop' });
  });

  it('stops when the cost alone is more than the minute allows', () => {
    expect(budgetWith().decide(11, NOW)).toEqual({ kind: 'stop' });
  });

  it('counts recorded spending in later decisions', () => {
    const budget = budgetWith();
    expect(budget.decide(8, NOW)).toEqual({ kind: 'send' });

    budget.record({ at: NOW, cost: 8 });

    expect(budget.decide(5, NOW)).toEqual({ kind: 'wait', ms: MINUTE });
  });

  it('reports what each window has spent and what is left of the day', () => {
    const budget = budgetWith(
      spentAgo(30 * SECOND, 1),
      spentAgo(30 * MINUTE, 2),
      spentAgo(20 * HOUR, 4),
      spentAgo(25 * HOUR, 8)
    );

    expect(budget.spent('minute', NOW)).toBe(1);
    expect(budget.spent('hour', NOW)).toBe(3);
    expect(budget.spent('day', NOW)).toBe(7);
    expect(budget.remainingToday(NOW)).toBe(43);
  });

  it('no longer counts an entry exactly one minute old in the minute', () => {
    const budget = budgetWith(spentAgo(MINUTE, 8));

    expect(budget.spent('minute', NOW)).toBe(0);
    expect(budget.decide(5, NOW)).toEqual({ kind: 'send' });
  });
});
