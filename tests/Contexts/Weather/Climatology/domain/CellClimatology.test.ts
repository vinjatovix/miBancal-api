import { describe, expect, it } from '@jest/globals';

import { InvalidArgumentException } from '../../../../../src/Contexts/shared/domain/errors/index.js';
import {
  CALENDAR_POSITIONS,
  CellClimatology,
  CLIMATOLOGY_SMOOTHING_DAYS,
  positionOf
} from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';
import type { DailyTemperatureSample } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { TemperatureSamplesMother } from './TemperatureSamplesMother.js';

const CELL = 'ezjmgt';
const PERIOD = { from: '2021-11-21', to: '2026-11-20' };
const COMPUTED_AT = new Date('2026-11-25T09:00:00.000Z');

const compute = (
  samples: DailyTemperatureSample[]
): CellClimatology | undefined =>
  CellClimatology.compute({
    cell: CELL,
    period: PERIOD,
    samples,
    computedAt: COMPUTED_AT
  });

const computed = (samples: DailyTemperatureSample[]): CellClimatology => {
  const climatology = compute(samples);
  if (climatology === undefined) {
    throw new TypeError('the samples should give a table');
  }
  return climatology;
};

const circularDistance = (p: number, q: number): number => {
  const distance = Math.abs(p - q);
  return Math.min(distance, CALENDAR_POSITIONS - distance);
};

const meanAround = (
  samples: ReadonlyArray<DailyTemperatureSample>,
  position: number,
  pick: (sample: DailyTemperatureSample) => number | undefined
): number => {
  const values = samples
    .filter(
      ({ date }) =>
        circularDistance(positionOf(date), position) <=
        CLIMATOLOGY_SMOOTHING_DAYS
    )
    .map(pick)
    .filter((value): value is number => value !== undefined);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

const entryAt = (climatology: CellClimatology, position: number) =>
  climatology.days[position - 1];

const seasonalMin = (position: number): number =>
  10 * Math.sin((2 * Math.PI * position) / CALENDAR_POSITIONS);
const seasonalMax = (position: number): number => 15 + position / 20;

describe('CellClimatology', () => {
  it('gives the constants back on all 366 days for constant temperatures', () => {
    const climatology = computed(
      TemperatureSamplesMother.constant(PERIOD.from, PERIOD.to, {
        min: 4,
        max: 21
      })
    );

    expect(climatology.days).toHaveLength(366);
    for (const { min, max } of climatology.days) {
      expect(min).toBeCloseTo(4, 10);
      expect(max).toBeCloseTo(21, 10);
    }
  });

  it('matches the circular seven-day means of a seasonal series on every day', () => {
    const samples = TemperatureSamplesMother.byPosition(
      PERIOD.from,
      PERIOD.to,
      seasonalMin,
      seasonalMax
    );
    const climatology = computed(samples);

    for (let position = 1; position <= CALENDAR_POSITIONS; position += 1) {
      const entry = entryAt(climatology, position);
      expect(entry?.min).toBeCloseTo(
        meanAround(samples, position, ({ min }) => min),
        10
      );
      expect(entry?.max).toBeCloseTo(
        meanAround(samples, position, ({ max }) => max),
        10
      );
    }
  });

  it.each([
    ['1 January, drawing on the last days of December', 1],
    ['29 February', 60],
    ['31 December, drawing on the first days of January', 366]
  ])('averages around %s', (_label, position) => {
    const samples = TemperatureSamplesMother.byPosition(
      PERIOD.from,
      PERIOD.to,
      seasonalMin,
      seasonalMax
    );

    const entry = entryAt(computed(samples), position);

    expect(entry?.max).toBeCloseTo(
      meanAround(samples, position, ({ max }) => max),
      10
    );
  });

  it('adds nothing at 29 February from a year without it', () => {
    const samples = TemperatureSamplesMother.byPosition(
      '2025-01-01',
      '2025-12-31',
      (position) => position,
      (position) => (position === 61 ? 100 : position)
    );

    const entry = entryAt(computed(samples), 60);

    expect(entry?.min).toBeCloseTo(60, 10);
    expect(entry?.max).toBeCloseTo((60 * 14 - 61 + 100) / 14, 10);
  });

  it('leaves a day without a minimum out of the minimum mean only', () => {
    const date = '2025-06-15';
    const samples = TemperatureSamplesMother.withMissingValues(
      TemperatureSamplesMother.withValuesOn(
        TemperatureSamplesMother.constant('2025-01-01', '2025-12-31'),
        date,
        { max: 30 }
      ),
      { min: [date] }
    );

    const entry = entryAt(computed(samples), positionOf(date));

    expect(entry?.min).toBeCloseTo(5, 10);
    expect(entry?.max).toBeCloseTo((14 * 15 + 30) / 15, 10);
  });

  it('gives no table when a calendar day has no minimum or maximum around it', () => {
    const samples = TemperatureSamplesMother.withoutPositions(
      TemperatureSamplesMother.constant(PERIOD.from, PERIOD.to),
      Array.from({ length: 15 }, (_, index) => 100 + index)
    );

    expect(compute(samples)).toBeUndefined();
  });

  it('gives no table when only the minimum is missing around a calendar day', () => {
    const all = TemperatureSamplesMother.constant('2025-01-01', '2025-12-31');
    const samples = TemperatureSamplesMother.withMissingValues(all, {
      min: all
        .filter(({ date }) => date >= '2025-04-10' && date <= '2025-04-24')
        .map(({ date }) => date)
    });

    expect(compute(samples)).toBeUndefined();
  });

  it('orders the entries from 1 January to 31 December with their month and day', () => {
    const { days } = computed(
      TemperatureSamplesMother.constant(PERIOD.from, PERIOD.to)
    );

    expect(days[0]).toEqual(expect.objectContaining({ month: 1, day: 1 }));
    expect(days[59]).toEqual(expect.objectContaining({ month: 2, day: 29 }));
    expect(days[60]).toEqual(expect.objectContaining({ month: 3, day: 1 }));
    expect(days[365]).toEqual(expect.objectContaining({ month: 12, day: 31 }));
  });

  it('gives the typical temperatures of any date by its month and day', () => {
    const climatology = computed(
      TemperatureSamplesMother.byPosition(
        PERIOD.from,
        PERIOD.to,
        seasonalMin,
        seasonalMax
      )
    );

    expect(climatology.typicalOn('2027-02-28')).toBe(climatology.days[58]);
    expect(climatology.typicalOn('2028-02-29')).toBe(climatology.days[59]);
  });

  it('refuses a date that is not a calendar day', () => {
    const climatology = computed(
      TemperatureSamplesMother.constant(PERIOD.from, PERIOD.to)
    );

    expect(() => climatology.typicalOn('someday')).toThrow(
      InvalidArgumentException
    );
  });

  it('keeps the computed values without rounding them', () => {
    const climatology = computed(
      TemperatureSamplesMother.constant(PERIOD.from, PERIOD.to, {
        min: 1 / 3,
        max: 2 / 3
      })
    );

    expect(climatology.days[100]?.min).toBeCloseTo(1 / 3, 10);
    expect(climatology.days[100]?.max).toBeCloseTo(2 / 3, 10);
  });

  it('round-trips through its primitives', () => {
    const climatology = computed(
      TemperatureSamplesMother.constant(PERIOD.from, PERIOD.to)
    );

    const restored = CellClimatology.fromPrimitives(climatology.toPrimitives());

    expect(restored.toPrimitives()).toEqual(climatology.toPrimitives());
  });
});
