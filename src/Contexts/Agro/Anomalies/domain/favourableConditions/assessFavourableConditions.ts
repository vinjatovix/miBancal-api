import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { SiteWeather } from '../../../shared/domain/siteWeather/index.js';
import { favourableStretches } from './favourableStretches.js';
import { judgeDay } from './judgeDay.js';
import type {
  FavourableConditionsEntry,
  FavourableConditionsEntryPrimitives,
  FavourableConditionsPrimitives,
  FavourableConditionsView,
  FavourableStretch,
  FavourableStretchPrimitives
} from './types/index.js';

export type FavourableConditionsAssessment = {
  readonly sheet: FavourableConditionsView;
  readonly days: readonly CalendarDate[];
  readonly weather: SiteWeather;
};

const isApproximate = ({
  approximate,
  wetLeaves
}: FavourableConditionsPrimitives): boolean =>
  approximate === true || wetLeaves !== undefined;

export const assessFavourableConditions = ({
  sheet,
  days,
  weather
}: FavourableConditionsAssessment): FavourableConditionsEntry => {
  const conditions = sheet.favourableConditions;
  const marked = days.map((date) => ({
    date,
    state: judgeDay(conditions, weather.weatherOn(date))
  }));

  return {
    slug: sheet.slug,
    name: sheet.name,
    category: sheet.category,
    ...(sheet.scientificName !== undefined && {
      scientificName: sheet.scientificName
    }),
    consecutiveDays: conditions.consecutiveDays,
    approximate: isApproximate(conditions),
    daysWithoutWeather: marked.filter(({ state }) => state === 'withoutWeather')
      .length,
    days: marked,
    stretches: favourableStretches(
      marked,
      conditions.consecutiveDays,
      weather.today
    )
  };
};

const stretchToPrimitives = (
  stretch: FavourableStretch
): FavourableStretchPrimitives => ({
  firstDay: stretch.firstDay.toString(),
  requirementMetOn: stretch.requirementMetOn.toString(),
  lastDay: stretch.lastDay.toString(),
  timing: stretch.timing
});

export const favourableConditionsEntryToPrimitives = (
  entry: FavourableConditionsEntry
): FavourableConditionsEntryPrimitives => ({
  slug: entry.slug,
  name: entry.name,
  category: entry.category,
  ...(entry.scientificName !== undefined && {
    scientificName: entry.scientificName
  }),
  consecutiveDays: entry.consecutiveDays,
  approximate: entry.approximate,
  daysWithoutWeather: entry.daysWithoutWeather,
  days: entry.days.map(({ date, state }) => ({
    date: date.toString(),
    state
  })),
  stretches: entry.stretches.map(stretchToPrimitives)
});
