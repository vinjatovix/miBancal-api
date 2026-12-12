import { describe, expect, it } from '@jest/globals';

import { DateRange } from '../../../../../src/Contexts/Weather/shared/domain/DateRange.js';
import { InvalidDateRangeError } from '../../../../../src/Contexts/Weather/shared/domain/errors/index.js';

const today = '2026-11-20';

describe('DateRange', () => {
  it('accepts an inclusive past range', () => {
    const range = DateRange.create({
      from: '2026-10-01',
      to: '2026-10-07',
      today
    });

    expect(range.toPrimitives()).toEqual({
      from: '2026-10-01',
      to: '2026-10-07'
    });
  });

  it('enumerates every civil day inclusively', () => {
    const range = DateRange.create({
      from: '2026-10-01',
      to: '2026-10-03',
      today
    });

    expect(range.eachDay()).toEqual(['2026-10-01', '2026-10-02', '2026-10-03']);
  });

  it('accepts a single-day range', () => {
    const range = DateRange.create({ from: today, to: today, today });

    expect(range.eachDay()).toEqual([today]);
  });

  it('rejects a start after the end', () => {
    expect(() =>
      DateRange.create({ from: '2026-10-07', to: '2026-10-01', today })
    ).toThrow(InvalidDateRangeError);
  });

  it('rejects an end in the future', () => {
    expect(() =>
      DateRange.create({ from: '2026-11-19', to: '2026-11-21', today })
    ).toThrow(InvalidDateRangeError);
  });

  it('rejects a span wider than the configured maximum', () => {
    expect(() =>
      DateRange.create({
        from: '2026-01-01',
        to: '2026-10-01',
        maxRangeDays: 30,
        today
      })
    ).toThrow(InvalidDateRangeError);
  });

  it.each(['2026-13-01', '2026-02-30', '20261001', 'not-a-date'])(
    'rejects a malformed or non-calendar date %p',
    (value) => {
      expect(() => DateRange.create({ from: value, to: today, today })).toThrow(
        InvalidDateRangeError
      );
    }
  );
});
