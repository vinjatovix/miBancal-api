import { EmergenceCountFrom } from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { invalidArgumentErrorsOf } from '../../../../shared/fixtures/invalidArgumentErrorsOf.js';

const COMMON_YEAR_MONTH_LENGTHS = [
  31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31
];

const refusedPaths = (month: number, day: number): string[] =>
  Object.keys(
    invalidArgumentErrorsOf(() =>
      EmergenceCountFrom.fromPrimitives({ month, day })
    )
  );

describe('EmergenceCountFrom', () => {
  it.each([
    [1, 1],
    [2, 28],
    [12, 31]
  ])('keeps month %i and day %i', (month, day) => {
    expect(
      EmergenceCountFrom.fromPrimitives({ month, day }).toPrimitives()
    ).toStrictEqual({ month, day });
  });

  it.each(
    COMMON_YEAR_MONTH_LENGTHS.map((length, index) => [index + 1, length])
  )(
    'accepts the last day of month %i and refuses the day after it',
    (month, length) => {
      expect(() =>
        EmergenceCountFrom.fromPrimitives({ month, day: length })
      ).not.toThrow();
      expect(refusedPaths(month, length + 1)).toEqual([
        'emergence.countFrom.day'
      ]);
    }
  );

  it.each([0, 13, 1.5, Number.NaN])(
    'refuses the month %d naming it',
    (month) => {
      expect(refusedPaths(month, 1)).toEqual(['emergence.countFrom.month']);
    }
  );

  it.each([
    [2, 29],
    [4, 31],
    [6, 31],
    [9, 31],
    [11, 31],
    [1, 0],
    [1, 1.5]
  ])(
    'refuses a day that does not exist every year (month %i, day %d)',
    (month, day) => {
      expect(refusedPaths(month, day)).toEqual(['emergence.countFrom.day']);
    }
  );
});
