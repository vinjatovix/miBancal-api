import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { SiteWeather } from '../../../shared/domain/siteWeather/index.js';

export const PAST_DAYS_SHOWN = 7;

export const FORECAST_DAYS_SHOWN = 16;

type OutlookWindow = Pick<SiteWeather, 'today' | 'lastForecastDay'>;

const lastDayShown = ({
  today,
  lastForecastDay
}: OutlookWindow): CalendarDate => {
  const furthest = today.addDays(FORECAST_DAYS_SHOWN - 1);
  if (lastForecastDay === undefined || furthest.isBefore(lastForecastDay)) {
    return furthest;
  }
  return lastForecastDay;
};

export const outlookDays = (weather: OutlookWindow): CalendarDate[] => {
  const first = weather.today.addDays(-PAST_DAYS_SHOWN);
  const count = first.daysUntil(lastDayShown(weather)) + 1;

  return Array.from({ length: count }, (_value, offset) =>
    first.addDays(offset)
  );
};
