import type {
  OpenMeteoSeriesBlock,
  OpenMeteoValue
} from '../../../../src/Contexts/Weather/shared/infrastructure/openMeteo/openMeteoAgronomy.js';

type Series = OpenMeteoValue[];

type DailySeries = {
  time?: string[];
  temperatureMax?: Series;
  temperatureMin?: Series;
  temperatureMean?: Series;
  precipitationSum?: Series;
};

type HourlySeries = {
  time?: string[];
  relativeHumidity?: Series;
};

type WireEntry = [string, string[] | Series | undefined];

const presentEntries = (entries: WireEntry[]): OpenMeteoSeriesBlock =>
  Object.fromEntries(entries.filter(([, values]) => values !== undefined));

export function openMeteoDailyBlock(series: DailySeries): OpenMeteoSeriesBlock {
  return presentEntries([
    ['time', series.time],
    ['temperature_2m_max', series.temperatureMax],
    ['temperature_2m_min', series.temperatureMin],
    ['temperature_2m_mean', series.temperatureMean],
    ['precipitation_sum', series.precipitationSum]
  ]);
}

export function openMeteoHourlyBlock(
  series: HourlySeries
): OpenMeteoSeriesBlock {
  return presentEntries([
    ['time', series.time],
    ['relative_humidity_2m', series.relativeHumidity]
  ]);
}
