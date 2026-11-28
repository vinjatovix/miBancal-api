import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { CellClimatology } from '../../../../Weather/Climatology/domain/index.js';
import type { GetWeatherOutlook } from '../../../../Weather/Outlook/application/useCases/GetWeatherOutlook.js';
import type { WeatherOutlook } from '../../../../Weather/Outlook/domain/index.js';
import type { DailyWeatherSample } from '../../../../Weather/shared/domain/index.js';
import type {
  SiteWeatherReader,
  SiteWeatherRequest
} from '../../application/weather/index.js';
import {
  mergeSiteWeatherNeeds,
  type DayTemperatures,
  type DayWeather,
  type ForecastDayTemperatures,
  type SiteWeather,
  type TypicalTemperatures
} from '../../domain/siteWeather/index.js';

export type OutlookSiteWeatherReaderDependencies = {
  getWeatherOutlook: GetWeatherOutlook;
};

const dayOf = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

const temperaturesOf = ({
  min,
  max
}: DailyWeatherSample): DayTemperatures | undefined =>
  min === undefined || max === undefined ? undefined : { min, max };

const pastByDay = (
  samples: readonly DailyWeatherSample[]
): ReadonlyMap<string, DayTemperatures> =>
  new Map(
    samples.flatMap((sample) => {
      const temperatures = temperaturesOf(sample);
      return temperatures === undefined ? [] : [[sample.date, temperatures]];
    })
  );

const forecastDays = (
  samples: readonly DailyWeatherSample[]
): ForecastDayTemperatures[] =>
  samples.flatMap((sample) => {
    const temperatures = temperaturesOf(sample);
    return temperatures === undefined
      ? []
      : [{ day: dayOf(sample.date), ...temperatures }];
  });

const typicalOf = (climatology: CellClimatology): TypicalTemperatures => ({
  on: (day: CalendarDate): DayTemperatures => {
    const { min, max } = climatology.typicalOn(day.toString());
    return { min, max };
  }
});

const weatherByDay = (
  samples: readonly DailyWeatherSample[]
): ReadonlyMap<string, DayWeather> =>
  new Map(samples.map(({ date, ...weather }) => [date, weather]));

const lastDayOf = (
  samples: readonly DailyWeatherSample[]
): CalendarDate | undefined => {
  const last = samples.at(-1);
  return last === undefined ? undefined : dayOf(last.date);
};

const siteWeatherOf = (outlook: WeatherOutlook): SiteWeather => {
  const past = pastByDay(outlook.past);
  const weather = weatherByDay([...outlook.past, ...outlook.forecast]);
  const lastForecastDay = lastDayOf(outlook.forecast);

  return {
    today: dayOf(outlook.today),
    forecast: forecastDays(outlook.forecast),
    ...(outlook.typical !== undefined && {
      typical: typicalOf(outlook.typical)
    }),
    ...(lastForecastDay !== undefined && { lastForecastDay }),
    pastOn: (day: CalendarDate): DayTemperatures | undefined =>
      past.get(day.toString()),
    weatherOn: (day: CalendarDate): DayWeather | undefined =>
      weather.get(day.toString())
  };
};

export class OutlookSiteWeatherReader implements SiteWeatherReader {
  private readonly getWeatherOutlook: GetWeatherOutlook;

  constructor({ getWeatherOutlook }: OutlookSiteWeatherReaderDependencies) {
    this.getWeatherOutlook = getWeatherOutlook;
  }

  async read(
    requests: readonly SiteWeatherRequest[]
  ): Promise<ReadonlyMap<string, SiteWeather>> {
    const entries = await Promise.all(
      mergeSiteWeatherNeeds(requests).map(
        async ({ siteId, coordinates, pastFrom }) => {
          const outlook = await this.getWeatherOutlook.execute({
            ...coordinates,
            ...(pastFrom !== undefined && { from: pastFrom.toString() })
          });
          return [siteId, siteWeatherOf(outlook)] as const;
        }
      )
    );

    return new Map(entries);
  }
}
