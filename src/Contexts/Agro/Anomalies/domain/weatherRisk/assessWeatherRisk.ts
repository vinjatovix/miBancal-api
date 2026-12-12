import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import type { SiteWeather } from '../../../shared/domain/siteWeather/index.js';
import { infectionEvents } from './infectionEvents.js';
import { judgeWeatherRiskDay } from './judgeWeatherRiskDay.js';
import type {
  InfectionEvent,
  InfectionEventPrimitives,
  WeatherRiskDay,
  WeatherRiskEntry,
  WeatherRiskEntryPrimitives,
  WeatherRiskView
} from './types/index.js';

export type WeatherRiskAssessment = {
  readonly sheet: WeatherRiskView;
  readonly days: readonly CalendarDate[];
  readonly weather: SiteWeather;
  readonly hemisphere: Hemisphere;
};

const isApproximate = (
  { riskSeason, infectionCriteria }: WeatherRiskView,
  hemisphere: Hemisphere
): boolean =>
  riskSeason.approximate === true ||
  infectionCriteria?.approximate === true ||
  hemisphere === 'south';

const eventsOf = (
  { infectionCriteria }: WeatherRiskView,
  days: readonly WeatherRiskDay[],
  today: CalendarDate
): InfectionEvent[] =>
  infectionCriteria === undefined
    ? []
    : infectionEvents(days, infectionCriteria.consecutiveDays, today);

export const assessWeatherRisk = ({
  sheet,
  days,
  weather,
  hemisphere
}: WeatherRiskAssessment): WeatherRiskEntry => {
  const judged = days.map((date) =>
    judgeWeatherRiskDay({
      date,
      weather: weather.weatherOn(date),
      riskSeason: sheet.riskSeason,
      infectionCriteria: sheet.infectionCriteria,
      hemisphere
    })
  );
  const marked = judged.map(({ day }) => day);

  return {
    slug: sheet.slug,
    name: sheet.name,
    category: sheet.category,
    ...(sheet.scientificName !== undefined && {
      scientificName: sheet.scientificName
    }),
    approximate: isApproximate(sheet, hemisphere),
    daysWithoutWeather: judged.filter(({ withoutWeather }) => withoutWeather)
      .length,
    days: marked,
    infectionEvents: eventsOf(sheet, marked, weather.today)
  };
};

const eventToPrimitives = (
  event: InfectionEvent
): InfectionEventPrimitives => ({
  firstDay: event.firstDay.toString(),
  requirementMetOn: event.requirementMetOn.toString(),
  lastDay: event.lastDay.toString(),
  timing: event.timing
});

export const weatherRiskEntryToPrimitives = (
  entry: WeatherRiskEntry
): WeatherRiskEntryPrimitives => ({
  slug: entry.slug,
  name: entry.name,
  category: entry.category,
  ...(entry.scientificName !== undefined && {
    scientificName: entry.scientificName
  }),
  approximate: entry.approximate,
  daysWithoutWeather: entry.daysWithoutWeather,
  days: entry.days.map(({ date, inSeason, infection }) => ({
    date: date.toString(),
    inSeason,
    ...(infection !== undefined && { infection })
  })),
  infectionEvents: entry.infectionEvents.map(eventToPrimitives)
});
