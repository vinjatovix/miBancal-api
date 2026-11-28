import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { CellClimatology } from '../../../../Weather/Climatology/domain/index.js';
import type { GetTemperatureOutlook } from '../../../../Weather/Outlook/application/useCases/GetTemperatureOutlook.js';
import type { TemperatureOutlook } from '../../../../Weather/Outlook/domain/index.js';
import type { DailyTemperatureSample } from '../../../../Weather/shared/domain/index.js';
import type {
  SiteWeatherReader,
  SiteWeatherRequest
} from '../../application/weather/index.js';
import {
  mergeSiteWeatherNeeds,
  type DayTemperatures,
  type ForecastDayTemperatures,
  type SiteWeather,
  type TypicalTemperatures
} from '../../domain/degreeDays/index.js';

export type OutlookSiteWeatherReaderDependencies = {
  getTemperatureOutlook: GetTemperatureOutlook;
};

const dayOf = (value: string): CalendarDate => CalendarDate.parse(value, 'day');

const temperaturesOf = ({
  min,
  max
}: DailyTemperatureSample): DayTemperatures | undefined =>
  min === undefined || max === undefined ? undefined : { min, max };

const pastByDay = (
  samples: readonly DailyTemperatureSample[]
): ReadonlyMap<string, DayTemperatures> =>
  new Map(
    samples.flatMap((sample) => {
      const temperatures = temperaturesOf(sample);
      return temperatures === undefined ? [] : [[sample.date, temperatures]];
    })
  );

const forecastDays = (
  samples: readonly DailyTemperatureSample[]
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

const siteWeatherOf = (outlook: TemperatureOutlook): SiteWeather => {
  const past = pastByDay(outlook.past);

  return {
    today: dayOf(outlook.today),
    forecast: forecastDays(outlook.forecast),
    ...(outlook.typical !== undefined && {
      typical: typicalOf(outlook.typical)
    }),
    pastOn: (day: CalendarDate): DayTemperatures | undefined =>
      past.get(day.toString())
  };
};

export class OutlookSiteWeatherReader implements SiteWeatherReader {
  private readonly getTemperatureOutlook: GetTemperatureOutlook;

  constructor({ getTemperatureOutlook }: OutlookSiteWeatherReaderDependencies) {
    this.getTemperatureOutlook = getTemperatureOutlook;
  }

  async read(
    requests: readonly SiteWeatherRequest[]
  ): Promise<ReadonlyMap<string, SiteWeather>> {
    const entries = await Promise.all(
      mergeSiteWeatherNeeds(requests).map(
        async ({ siteId, coordinates, pastFrom }) => {
          const outlook = await this.getTemperatureOutlook.execute({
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
