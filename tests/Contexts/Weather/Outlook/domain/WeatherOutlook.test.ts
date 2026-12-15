import { describe, expect, it } from '@jest/globals';

import {
  mergePastDays,
  providerSamples
} from '../../../../../src/Contexts/Weather/Outlook/domain/index.js';
import type { DailyWeatherSample } from '../../../../../src/Contexts/Weather/shared/domain/index.js';

const sample = (
  date: string,
  min: number,
  max: number
): DailyWeatherSample => ({ date, min, max });

const humid = (
  value: DailyWeatherSample,
  humidHours: number,
  precipitation: number
): DailyWeatherSample => ({ ...value, humidHours, precipitation });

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

  it('keeps a stored day whole over the provider day of the same date', () => {
    const merged = mergePastDays({
      ...window,
      stored: [sample('2026-06-02', 10, 20)],
      provider: [humid(sample('2026-06-02', 1, 2), 8, 3)]
    });

    expect(merged).toEqual([sample('2026-06-02', 10, 20)]);
  });

  it('keeps the humid hours and precipitation of every source', () => {
    const merged = mergePastDays({
      ...window,
      stored: [humid(sample('2026-06-02', 10, 20), 5, 1.2)],
      provider: [humid(sample('2026-06-03', 1, 2), 9, 4)]
    });

    expect(merged).toEqual([
      humid(sample('2026-06-02', 10, 20), 5, 1.2),
      humid(sample('2026-06-03', 1, 2), 9, 4)
    ]);
  });
});

describe('providerSamples', () => {
  it('keeps the past days as they are and maps each forecast day', () => {
    const recent = { ...humid(sample('2026-06-09', 3, 4), 7, 0.4), mean: 3.5 };

    expect(
      providerSamples({
        recentDays: [recent],
        days: [
          {
            date: '2026-06-10',
            temperature: { min: 10, max: 20, mean: 15 },
            precipitation: 2.5,
            humidHours: 11,
            relativeHumidity: { min: 60, max: 95, mean: 82 },
            leafWetness: { probabilityMean: 30 }
          },
          { date: '2026-06-11', temperature: { min: 11 } }
        ]
      })
    ).toEqual([
      recent,
      {
        date: '2026-06-10',
        min: 10,
        max: 20,
        mean: 15,
        humidHours: 11,
        precipitation: 2.5
      },
      { date: '2026-06-11', min: 11 }
    ]);
  });
});
