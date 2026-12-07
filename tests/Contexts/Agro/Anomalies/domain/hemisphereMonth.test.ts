import { seasonMonthOf } from '../../../../../src/Contexts/Agro/Anomalies/domain/hemisphereMonth.js';
import { day } from '../../shared/domain/siteWeather/SiteWeatherMother.js';

describe('seasonMonthOf', () => {
  it('returns the month of the day in the north', () => {
    expect(seasonMonthOf(day('2026-07-15'), 'north')).toBe(7);
  });

  it.each([
    ['2026-07-15', 1],
    ['2026-01-15', 7],
    ['2026-12-31', 6]
  ])('matches %s in the south as month %d', (date, month) => {
    expect(seasonMonthOf(day(date), 'south')).toBe(month);
  });
});
