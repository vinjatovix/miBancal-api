import { toStoredAgronomicMeasurements } from '../../shared/domain/index.js';
import {
  dailyAgronomyIdentifiers,
  dailyPrecipitationAt,
  dailyTemperatureAt,
  humidHoursByDate,
  OPEN_METEO_BASE_DAILY_IDENTIFIERS,
  OPEN_METEO_HUMID_HOURS_IDENTIFIER,
  readDailyAgronomy,
  reportedTimezone,
  SHARED_DAILY_AGRONOMY,
  soilAgronomyByDate,
  soilAgronomyIdentifiers,
  type OpenMeteoSeriesBlock,
  type SoilAgronomyByDate,
  type SoilAgronomySpec,
  type SoilSeriesSpec
} from '../../shared/infrastructure/openMeteo/openMeteoAgronomy.js';
import type { ArchiveDay } from '../domain/index.js';

const archiveBands = (measurement: string): SoilSeriesSpec => [
  { identifier: `${measurement}_0_to_7cm`, fromCm: 0, toCm: 7 },
  { identifier: `${measurement}_7_to_28cm`, fromCm: 7, toCm: 28 },
  { identifier: `${measurement}_28_to_100cm`, fromCm: 28, toCm: 100 },
  { identifier: `${measurement}_100_to_255cm`, fromCm: 100, toCm: 255 }
];

const ARCHIVE_SOIL_AGRONOMY: SoilAgronomySpec = {
  soilTemperature: archiveBands('soil_temperature'),
  soilMoisture: archiveBands('soil_moisture')
};

export const ARCHIVE_DAILY_IDENTIFIERS: ReadonlyArray<string> = [
  ...OPEN_METEO_BASE_DAILY_IDENTIFIERS,
  ...dailyAgronomyIdentifiers(SHARED_DAILY_AGRONOMY)
];

export const ARCHIVE_BASE_HOURLY_IDENTIFIERS: ReadonlyArray<string> = [
  OPEN_METEO_HUMID_HOURS_IDENTIFIER
];

export const ARCHIVE_HOURLY_IDENTIFIERS: ReadonlyArray<string> = [
  ...ARCHIVE_BASE_HOURLY_IDENTIFIERS,
  ...soilAgronomyIdentifiers(ARCHIVE_SOIL_AGRONOMY)
];

export type OpenMeteoArchivePayload = {
  timezone?: string;
  daily?: OpenMeteoSeriesBlock;
  hourly?: OpenMeteoSeriesBlock;
};

type HourlyByDate = {
  readonly soilOn: SoilAgronomyByDate;
  readonly humidHours: ReadonlyMap<string, number>;
};

const buildDay = (
  daily: OpenMeteoSeriesBlock,
  { soilOn, humidHours: humidHoursOn }: HourlyByDate,
  timezone: string | undefined,
  index: number
): ArchiveDay => {
  const date = daily.time?.[index] ?? '';
  const precipitationTotal = dailyPrecipitationAt(daily, index);
  const humidHours = humidHoursOn.get(date);
  const agronomy = toStoredAgronomicMeasurements({
    ...readDailyAgronomy(SHARED_DAILY_AGRONOMY, daily, index),
    ...soilOn(date)
  });

  return {
    date,
    temperature: dailyTemperatureAt(daily, index),
    ...(precipitationTotal !== undefined ? { precipitationTotal } : {}),
    ...(humidHours !== undefined ? { humidHours } : {}),
    ...(agronomy !== undefined ? { agronomy } : {}),
    ...(timezone !== undefined ? { timezone } : {})
  };
};

export const mapOpenMeteoArchive = (
  payload: OpenMeteoArchivePayload
): ArchiveDay[] => {
  const daily = payload.daily ?? {};
  const hourly: HourlyByDate = {
    soilOn: soilAgronomyByDate(ARCHIVE_SOIL_AGRONOMY, payload.hourly),
    humidHours: humidHoursByDate(payload.hourly)
  };
  const timezone = reportedTimezone(payload.timezone);

  return (daily.time ?? []).map((_, index) =>
    buildDay(daily, hourly, timezone, index)
  );
};
