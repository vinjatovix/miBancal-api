import type {
  AgronomicMeasurements,
  MinMaxMean,
  RawAgronomicMeasurements,
  SoilDepth
} from '../../domain/index.js';
import { hourlyDailyCount } from './hourlyDailyCount.js';
import { hourlyDailyMean } from './hourlyDailyMean.js';

export type OpenMeteoValue = number | string | null;

export type OpenMeteoSeriesBlock = {
  time?: string[];
  [identifier: string]: ReadonlyArray<OpenMeteoValue> | undefined;
};

type SoilMeasurement = 'soilTemperature' | 'soilMoisture';

type DailyMeasurement = Exclude<keyof AgronomicMeasurements, SoilMeasurement>;

type DailyIdentifiers = string | Readonly<Record<string, string>>;

export type DailyAgronomySpec = Readonly<
  Partial<Record<DailyMeasurement, DailyIdentifiers>>
>;

export type SoilSeriesSpec = ReadonlyArray<SoilDepth & { identifier: string }>;

export type SoilAgronomySpec = Readonly<
  Partial<Record<SoilMeasurement, SoilSeriesSpec>>
>;

export const SHARED_DAILY_AGRONOMY: DailyAgronomySpec = {
  et0: 'et0_fao_evapotranspiration',
  vpd: { max: 'vapour_pressure_deficit_max' },
  photoperiod: {
    daylightSeconds: 'daylight_duration',
    sunshineSeconds: 'sunshine_duration',
    sunrise: 'sunrise',
    sunset: 'sunset'
  },
  relativeHumidity: {
    min: 'relative_humidity_2m_min',
    max: 'relative_humidity_2m_max',
    mean: 'relative_humidity_2m_mean'
  },
  precipitationHours: 'precipitation_hours',
  wind: { speedMax: 'wind_speed_10m_max', gustsMax: 'wind_gusts_10m_max' },
  solarRadiation: { shortwaveSum: 'shortwave_radiation_sum' },
  weatherCode: 'weather_code'
};

export const OPEN_METEO_BASE_DAILY_IDENTIFIERS: ReadonlyArray<string> = [
  'temperature_2m_max',
  'temperature_2m_min',
  'temperature_2m_mean',
  'precipitation_sum'
];

export const HUMID_HOURS_THRESHOLD = 90;

export const OPEN_METEO_HUMID_HOURS_IDENTIFIER = 'relative_humidity_2m';

const isHumidHour = (relativeHumidity: number): boolean =>
  relativeHumidity >= HUMID_HOURS_THRESHOLD;

const TEMPERATURE_IDENTIFIERS: Readonly<Record<keyof MinMaxMean, string>> = {
  min: 'temperature_2m_min',
  max: 'temperature_2m_max',
  mean: 'temperature_2m_mean'
};

const numberAt = (
  block: OpenMeteoSeriesBlock,
  identifier: string,
  index: number
): number | undefined => {
  const value = block[identifier]?.[index];
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
};

export const dailyTemperatureAt = (
  daily: OpenMeteoSeriesBlock,
  index: number
): MinMaxMean =>
  Object.fromEntries(
    Object.entries(TEMPERATURE_IDENTIFIERS).flatMap(([field, identifier]) => {
      const value = numberAt(daily, identifier, index);
      return value === undefined ? [] : [[field, value]];
    })
  );

export const dailyPrecipitationAt = (
  daily: OpenMeteoSeriesBlock,
  index: number
): number | undefined => numberAt(daily, 'precipitation_sum', index);

export const reportedTimezone = (timezone: unknown): string | undefined =>
  typeof timezone === 'string' && timezone.length > 0 ? timezone : undefined;

const identifiersOf = (identifiers: DailyIdentifiers): string[] =>
  typeof identifiers === 'string' ? [identifiers] : Object.values(identifiers);

export const dailyAgronomyIdentifiers = (spec: DailyAgronomySpec): string[] =>
  Object.values(spec).flatMap(identifiersOf);

export const soilAgronomyIdentifiers = (spec: SoilAgronomySpec): string[] =>
  Object.values(spec).flatMap((series) =>
    series.map(({ identifier }) => identifier)
  );

const valueAt = (
  block: OpenMeteoSeriesBlock,
  identifier: string,
  index: number
): OpenMeteoValue | undefined => block[identifier]?.[index];

const readIdentifiers = (
  block: OpenMeteoSeriesBlock,
  identifiers: DailyIdentifiers,
  index: number
): unknown =>
  typeof identifiers === 'string'
    ? valueAt(block, identifiers, index)
    : Object.fromEntries(
        Object.entries(identifiers).map(([field, identifier]) => [
          field,
          valueAt(block, identifier, index)
        ])
      );

export const readDailyAgronomy = (
  spec: DailyAgronomySpec,
  daily: OpenMeteoSeriesBlock,
  index: number
): RawAgronomicMeasurements =>
  Object.fromEntries(
    Object.entries(spec).map(([measurement, identifiers]) => [
      measurement,
      readIdentifiers(daily, identifiers, index)
    ])
  );

const numericSeries = (
  block: OpenMeteoSeriesBlock,
  identifier: string
): Array<number | null> =>
  (block[identifier] ?? []).map((value) =>
    typeof value === 'number' ? value : null
  );

export const humidHoursByDate = (
  hourly: OpenMeteoSeriesBlock | undefined
): Map<string, number> =>
  hourlyDailyCount(
    hourly?.time ?? [],
    numericSeries(hourly ?? {}, OPEN_METEO_HUMID_HOURS_IDENTIFIER),
    isHumidHour
  );

export type SoilAgronomyByDate = (date: string) => RawAgronomicMeasurements;

export const soilAgronomyByDate = (
  spec: SoilAgronomySpec,
  hourly: OpenMeteoSeriesBlock | undefined
): SoilAgronomyByDate => {
  const time = hourly?.time ?? [];
  const meansBySeries = Object.entries(spec).map(
    ([measurement, series]) =>
      [
        measurement,
        series.map(({ identifier, fromCm, toCm }) => ({
          fromCm,
          toCm,
          means: hourlyDailyMean(time, numericSeries(hourly ?? {}, identifier))
        }))
      ] as const
  );

  return (date) =>
    Object.fromEntries(
      meansBySeries.map(([measurement, layers]) => [
        measurement,
        layers.map(({ fromCm, toCm, means }) => ({
          fromCm,
          toCm,
          mean: means.get(date)
        }))
      ])
    );
};
