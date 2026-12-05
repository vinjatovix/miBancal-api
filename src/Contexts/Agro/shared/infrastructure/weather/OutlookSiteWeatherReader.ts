import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../shared/domain/spatial/index.js';
import type { CellClimatology } from '../../../../Weather/Climatology/domain/index.js';
import type { GetWeatherOutlook } from '../../../../Weather/Outlook/application/useCases/GetWeatherOutlook.js';
import type { WeatherOutlook } from '../../../../Weather/Outlook/domain/index.js';
import type { DailyWeatherSample } from '../../../../Weather/shared/domain/index.js';
import type {
  SiteWeatherReader,
  SiteWeatherRequest
} from '../../application/weather/index.js';
import {
  groupSiteWeatherNeedsByCell,
  type DayTemperatures,
  type DayWeather,
  type ForecastDayTemperatures,
  type SiteCoordinates,
  type SiteWeather,
  type TypicalTemperatures
} from '../../domain/siteWeather/index.js';

export type OutlookSiteWeatherReaderDependencies = {
  getWeatherOutlook: GetWeatherOutlook;
  weatherGeohashPrecision: number;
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
  private readonly precision: number;

  constructor({
    getWeatherOutlook,
    weatherGeohashPrecision
  }: OutlookSiteWeatherReaderDependencies) {
    this.getWeatherOutlook = getWeatherOutlook;
    this.precision = weatherGeohashPrecision;
  }

  async read(
    requests: readonly SiteWeatherRequest[]
  ): Promise<ReadonlyMap<string, SiteWeather>> {
    const groups = groupSiteWeatherNeedsByCell(requests, (coordinates) =>
      this.cellOf(coordinates)
    );
    const entries = await Promise.all(
      groups.map(async ({ coordinates, pastFrom, siteIds }) => {
        const outlook = await this.getWeatherOutlook.execute({
          ...coordinates,
          ...(pastFrom !== undefined && { from: pastFrom.toString() })
        });
        const weather = siteWeatherOf(outlook);

        return siteIds.map((siteId) => [siteId, weather] as const);
      })
    );

    return new Map(entries.flat());
  }

  private cellOf(coordinates: SiteCoordinates): string {
    return GeographicCell.fromCoordinates(
      Coordinates.fromPrimitives(coordinates),
      this.precision
    ).value;
  }
}
