import { describe, expect, it } from '@jest/globals';

import {
  CALENDAR_POSITIONS,
  calendarDayAt,
  calendarPosition,
  positionOf
} from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';

describe('calendarPosition', () => {
  it.each([
    [1, 1, 1],
    [2, 29, 60],
    [3, 1, 61],
    [12, 31, 366]
  ])('places %i/%i at position %i', (month, day, expected) => {
    expect(calendarPosition(month, day)).toBe(expected);
  });

  it('gives a date the same position in leap and non-leap years', () => {
    expect(positionOf('2025-03-01')).toBe(61);
    expect(positionOf('2024-03-01')).toBe(61);
    expect(positionOf('2028-02-29')).toBe(60);
  });

  it('turns every position back into its month and day', () => {
    for (let position = 1; position <= CALENDAR_POSITIONS; position += 1) {
      const { month, day } = calendarDayAt(position);

      expect(calendarPosition(month, day)).toBe(position);
    }
  });

  it('names the calendar day at the edges of the year and of February', () => {
    expect(calendarDayAt(1)).toEqual({ month: 1, day: 1 });
    expect(calendarDayAt(60)).toEqual({ month: 2, day: 29 });
    expect(calendarDayAt(366)).toEqual({ month: 12, day: 31 });
  });
});
