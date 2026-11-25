import { positionOf } from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';
import {
  addCivilDays,
  civilDaysInclusive,
  type DailyTemperatureSample
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';

type ValueOn = (date: string) => number;

type MissingValues = {
  min?: ReadonlyArray<string>;
  max?: ReadonlyArray<string>;
};

const between = (
  from: string,
  to: string,
  minOn: ValueOn,
  maxOn: ValueOn
): DailyTemperatureSample[] =>
  Array.from({ length: civilDaysInclusive(from, to) }, (_, index) => {
    const date = addCivilDays(from, index);
    return { date, min: minOn(date), max: maxOn(date) };
  });

const withoutValues = (
  { date, min, max }: DailyTemperatureSample,
  missing: MissingValues
): DailyTemperatureSample => ({
  date,
  ...(min !== undefined && !(missing.min ?? []).includes(date) ? { min } : {}),
  ...(max !== undefined && !(missing.max ?? []).includes(date) ? { max } : {})
});

export const TemperatureSamplesMother = {
  constant: (
    from: string,
    to: string,
    { min = 5, max = 15 }: { min?: number; max?: number } = {}
  ): DailyTemperatureSample[] =>
    between(
      from,
      to,
      () => min,
      () => max
    ),

  byPosition: (
    from: string,
    to: string,
    minAt: (position: number) => number,
    maxAt: (position: number) => number
  ): DailyTemperatureSample[] =>
    between(
      from,
      to,
      (date) => minAt(positionOf(date)),
      (date) => maxAt(positionOf(date))
    ),

  withMissingValues: (
    samples: ReadonlyArray<DailyTemperatureSample>,
    missing: MissingValues
  ): DailyTemperatureSample[] =>
    samples.map((sample) => withoutValues(sample, missing)),

  withValuesOn: (
    samples: ReadonlyArray<DailyTemperatureSample>,
    date: string,
    values: { min?: number; max?: number }
  ): DailyTemperatureSample[] =>
    samples.map((sample) =>
      sample.date === date ? { ...sample, ...values } : sample
    ),

  withoutPositions: (
    samples: ReadonlyArray<DailyTemperatureSample>,
    positions: ReadonlyArray<number>
  ): DailyTemperatureSample[] =>
    samples.filter((sample) => !positions.includes(positionOf(sample.date)))
};
