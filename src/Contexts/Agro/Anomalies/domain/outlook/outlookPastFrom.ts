import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import { earlierOf } from '../../../shared/domain/siteWeather/index.js';
import {
  countFromIn,
  type PestEmergenceView,
  seasonContaining
} from '../emergence/index.js';
import { PAST_DAYS_SHOWN, type WeatherRiskView } from '../weatherRisk/index.js';

export type OutlookPastFromInput = {
  readonly pests: readonly PestEmergenceView[];
  readonly weatherRisks: readonly WeatherRiskView[];
  readonly hemisphere: Hemisphere;
  readonly now: Date;
};

// The site's day, unknown until the weather is read, is never earlier than
// yesterday in UTC, so no count-from day it needs can be earlier than these.
export const outlookPastFrom = ({
  pests,
  weatherRisks,
  hemisphere,
  now
}: OutlookPastFromInput): CalendarDate | undefined => {
  const earliestSiteToday = CalendarDate.utcDayOf(now).addDays(-1);
  const season = seasonContaining(earliestSiteToday, hemisphere);
  const weatherRisksFrom =
    weatherRisks.length > 0
      ? earliestSiteToday.addDays(-PAST_DAYS_SHOWN)
      : undefined;

  return pests
    .map(({ emergence }) =>
      countFromIn(season, emergence.countFrom, hemisphere)
    )
    .reduce<CalendarDate | undefined>(
      (earliest, day) => earlierOf(earliest, day),
      weatherRisksFrom
    );
};
