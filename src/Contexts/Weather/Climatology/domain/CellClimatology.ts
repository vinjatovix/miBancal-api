import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { DailyTemperatureSample } from '../../shared/domain/index.js';
import {
  CALENDAR_POSITIONS,
  calendarDayAt,
  CLIMATOLOGY_SMOOTHING_DAYS,
  positionOf
} from './calendarPosition.js';

export const CLIMATOLOGY_REFRESH_AGE_DAYS = 365;

const MS_PER_DAY = 86_400_000;

export type ClimatologyDay = {
  readonly month: number;
  readonly day: number;
  readonly min: number;
  readonly max: number;
};

export type ClimatologyPeriod = {
  readonly from: string;
  readonly to: string;
};

export type CellClimatologyPrimitives = {
  cell: string;
  period: ClimatologyPeriod;
  computedAt: Date;
  days: ClimatologyDay[];
};

export type ComputeClimatologyInput = {
  cell: string;
  period: ClimatologyPeriod;
  samples: ReadonlyArray<DailyTemperatureSample>;
  computedAt: Date;
};

type PositionTotals = {
  sums: number[];
  counts: number[];
};

const emptyTotals = (): PositionTotals => ({
  sums: new Array<number>(CALENDAR_POSITIONS).fill(0),
  counts: new Array<number>(CALENDAR_POSITIONS).fill(0)
});

const addSample = (
  totals: PositionTotals,
  index: number,
  value: number | undefined
): void => {
  if (value === undefined) {
    return;
  }
  totals.sums[index] = (totals.sums[index] ?? 0) + value;
  totals.counts[index] = (totals.counts[index] ?? 0) + 1;
};

const wrappedIndex = (index: number): number =>
  (index + CALENDAR_POSITIONS) % CALENDAR_POSITIONS;

const smoothedMean = (
  totals: PositionTotals,
  index: number
): number | undefined => {
  let sum = 0;
  let count = 0;
  for (
    let offset = -CLIMATOLOGY_SMOOTHING_DAYS;
    offset <= CLIMATOLOGY_SMOOTHING_DAYS;
    offset += 1
  ) {
    const neighbour = wrappedIndex(index + offset);
    sum += totals.sums[neighbour] ?? 0;
    count += totals.counts[neighbour] ?? 0;
  }
  return count === 0 ? undefined : sum / count;
};

const typicalDays = (
  minimum: PositionTotals,
  maximum: PositionTotals
): ClimatologyDay[] | undefined => {
  const days: ClimatologyDay[] = [];
  for (let index = 0; index < CALENDAR_POSITIONS; index += 1) {
    const min = smoothedMean(minimum, index);
    const max = smoothedMean(maximum, index);
    if (min === undefined || max === undefined) {
      return undefined;
    }
    days.push({ ...calendarDayAt(index + 1), min, max });
  }
  return days;
};

export class CellClimatology {
  readonly cell: string;
  readonly period: ClimatologyPeriod;
  readonly computedAt: Date;
  readonly days: ReadonlyArray<ClimatologyDay>;

  private constructor({
    cell,
    period,
    computedAt,
    days
  }: CellClimatologyPrimitives) {
    this.cell = cell;
    this.period = period;
    this.computedAt = computedAt;
    this.days = days;
  }

  static compute({
    cell,
    period,
    samples,
    computedAt
  }: ComputeClimatologyInput): CellClimatology | undefined {
    const minimum = emptyTotals();
    const maximum = emptyTotals();
    for (const { date, min, max } of samples) {
      const index = positionOf(date) - 1;
      addSample(minimum, index, min);
      addSample(maximum, index, max);
    }

    const days = typicalDays(minimum, maximum);
    return days === undefined
      ? undefined
      : new CellClimatology({ cell, period, computedAt, days });
  }

  static fromPrimitives(
    primitives: CellClimatologyPrimitives
  ): CellClimatology {
    return new CellClimatology({
      ...primitives,
      period: { ...primitives.period },
      days: primitives.days.map((day) => ({ ...day }))
    });
  }

  static isDueForRefresh(computedAt: Date, now: Date): boolean {
    return (
      now.getTime() - computedAt.getTime() >=
      CLIMATOLOGY_REFRESH_AGE_DAYS * MS_PER_DAY
    );
  }

  typicalOn(civilDay: string): ClimatologyDay {
    const entry = this.days[positionOf(civilDay) - 1];
    if (entry === undefined) {
      throw new InvalidArgumentException(
        `<CellClimatology> ${civilDay} is not a calendar day`
      );
    }
    return entry;
  }

  toPrimitives(): CellClimatologyPrimitives {
    return {
      cell: this.cell,
      period: { ...this.period },
      computedAt: this.computedAt,
      days: this.days.map((day) => ({ ...day }))
    };
  }
}
