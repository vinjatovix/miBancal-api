import { describe, expect, it } from '@jest/globals';

import { mergePastDays } from '../../../../../src/Contexts/Weather/Outlook/domain/index.js';
import type { DailyTemperatureSample } from '../../../../../src/Contexts/Weather/shared/domain/index.js';

const sample = (
  date: string,
  min: number,
  max: number
): DailyTemperatureSample => ({ date, min, max });

describe('mergePastDays', () => {
  const window = { from: '2026-06-01', today: '2026-06-05' };

  it('keeps a stored day over a provider day', () => {
    const merged = mergePastDays({
      ...window,
      stored: [sample('2026-06-02', 10, 20)],
      provider: [sample('2026-06-02', 1, 2)]
    });

    expect(merged).toEqual([sample('2026-06-02', 10, 20)]);
  });

  it('fills the days missing from storage with provider days', () => {
    const merged = mergePastDays({
      ...window,
      stored: [sample('2026-06-01', 10, 20)],
      provider: [sample('2026-06-03', 11, 21), sample('2026-06-04', 12, 22)]
    });

    expect(merged.map(({ date }) => date)).toEqual([
      '2026-06-01',
      '2026-06-03',
      '2026-06-04'
    ]);
  });

  it('leaves out a day found in neither source', () => {
    const merged = mergePastDays({
      ...window,
      stored: [sample('2026-06-01', 10, 20)],
      provider: [sample('2026-06-04', 12, 22)]
    });

    expect(merged.map(({ date }) => date)).not.toContain('2026-06-02');
  });

  it('returns one ascending entry per day within the window only', () => {
    const merged = mergePastDays({
      ...window,
      stored: [sample('2026-06-03', 10, 20), sample('2026-05-31', 1, 2)],
      provider: [
        sample('2026-06-05', 9, 9),
        sample('2026-06-01', 8, 18),
        sample('2026-06-03', 1, 1)
      ]
    });

    expect(merged).toEqual([
      sample('2026-06-01', 8, 18),
      sample('2026-06-03', 10, 20)
    ]);
  });
});
