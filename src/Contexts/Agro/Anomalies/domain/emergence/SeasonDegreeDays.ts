import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  dailyDegreeDays,
  type DegreeDayProfile
} from '../../../shared/domain/degreeDays/index.js';
import type { SiteWeather } from '../../../shared/domain/siteWeather/index.js';

export type SeasonDegreeDaysInput = {
  readonly weather: SiteWeather;
  readonly profile: DegreeDayProfile;
  readonly from: CalendarDate;
  readonly today: CalendarDate;
};

type SeasonDay = {
  readonly day: CalendarDate;
  readonly degreeDays: number | undefined;
};

const completedDays = (
  from: CalendarDate,
  today: CalendarDate
): CalendarDate[] =>
  Array.from({ length: Math.max(0, from.daysUntil(today)) }, (_value, offset) =>
    from.addDays(offset)
  );

export class SeasonDegreeDays {
  private constructor(private readonly days: readonly SeasonDay[]) {}

  static build({
    weather,
    profile,
    from,
    today
  }: SeasonDegreeDaysInput): SeasonDegreeDays {
    return new SeasonDegreeDays(
      completedDays(from, today).map((day) => {
        const temperatures = weather.pastOn(day);

        return {
          day,
          degreeDays:
            temperatures === undefined
              ? undefined
              : dailyDegreeDays(temperatures, profile)
        };
      })
    );
  }

  get total(): number {
    return this.days.reduce(
      (sum, { degreeDays }) => sum + (degreeDays ?? 0),
      0
    );
  }

  get daysWithoutWeather(): number {
    return this.days.filter(({ degreeDays }) => degreeDays === undefined)
      .length;
  }

  reachedOn(target: number): CalendarDate | undefined {
    let sum = 0;

    for (const { day, degreeDays } of this.days) {
      sum += degreeDays ?? 0;
      if (sum >= target) return day;
    }

    return undefined;
  }
}
