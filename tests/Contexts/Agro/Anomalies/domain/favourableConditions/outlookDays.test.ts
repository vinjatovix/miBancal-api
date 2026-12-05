import { outlookDays } from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
import { SiteWeatherMother } from '../../../shared/domain/siteWeather/SiteWeatherMother.js';

const TODAY = '2026-11-28';

const datesShown = (lastForecastDay?: string): string[] => {
  const site = SiteWeatherMother.on(TODAY);
  const weather = (
    lastForecastDay === undefined
      ? site
      : site.withLastForecastDay(lastForecastDay)
  ).build();

  return outlookDays(weather).map((day) => day.toString());
};

describe('outlookDays', () => {
  it('lists the 7 days before today and the forecast days, in calendar order', () => {
    const days = datesShown('2026-12-13');

    expect(days).toHaveLength(23);
    expect(days[0]).toBe('2026-11-21');
    expect(days[6]).toBe('2026-11-27');
    expect(days[7]).toBe(TODAY);
    expect(days.at(-1)).toBe('2026-12-13');
    expect([...days].sort((a, b) => a.localeCompare(b))).toEqual(days);
  });

  it('lists only the days a short forecast holds', () => {
    const days = datesShown('2026-12-08');

    expect(days).toHaveLength(18);
    expect(days.filter((day) => day >= TODAY)).toHaveLength(11);
    expect(days.at(-1)).toBe('2026-12-08');
  });

  it('lists at most 16 forecast days', () => {
    expect(datesShown('2026-12-20').at(-1)).toBe('2026-12-13');
  });

  it('lists the 16 days from today when there is no forecast', () => {
    const days = datesShown();

    expect(days).toHaveLength(23);
    expect(days.at(-1)).toBe('2026-12-13');
  });
});
