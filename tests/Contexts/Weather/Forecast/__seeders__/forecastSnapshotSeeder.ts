import {
  FORECAST_SOURCE,
  type WeatherForecast,
  type WeatherForecastDay
} from '../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import {
  OPEN_METEO_FORECAST_MAX_DAYS,
  type DailyWeatherSample
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

export type RetiredDegreeDaysForecastDay = WeatherForecastDay & {
  gdd?: number;
};

export type ForecastSnapshot = Omit<WeatherForecast, 'days'> & {
  days: RetiredDegreeDaysForecastDay[];
};

export type ForecastSnapshotFreshness = 'fresh' | 'expiredWithinGrace';

export type ForecastSnapshotSeed = {
  cell: string;
  coordinates: { latitude: number; longitude: number };
  freshness: ForecastSnapshotFreshness;
  withAgronomy?: boolean;
  withRetiredDegreeDays?: boolean;
  humidHours?: number;
  recentDays?: DailyWeatherSample[];
  timezone?: string;
  dayAnchor?: number;
  stampedAt?: number;
};

export type ForecastSnapshotContents = Pick<
  ForecastSnapshotSeed,
  'withAgronomy' | 'withRetiredDegreeDays' | 'humidHours'
>;

const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_DAY = 86_400_000;
const SNAPSHOT_TIMEZONE = 'Europe/Madrid';
const RETIRED_DEGREE_DAYS = 11.58;

const SNAPSHOT_WINDOWS: Record<
  ForecastSnapshotFreshness,
  { generatedSecondsAgo: number; expiresInSeconds: number }
> = {
  fresh: { generatedSecondsAgo: 60, expiresInSeconds: 3600 },
  expiredWithinGrace: { generatedSecondsAgo: 10_000, expiresInSeconds: -1_000 }
};

const secondsFrom = (instant: number, seconds: number): string =>
  new Date(instant + seconds * MILLISECONDS_PER_SECOND).toISOString();

const civilDayFrom = (instant: number, offset: number): string =>
  new Date(instant + offset * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);

export const buildForecastSnapshotDay = (
  date: string,
  {
    withAgronomy = false,
    withRetiredDegreeDays = false,
    humidHours
  }: ForecastSnapshotContents
): RetiredDegreeDaysForecastDay => ({
  date,
  temperature: { min: 10, max: 20, mean: 15 },
  precipitation: 0.5,
  ...(humidHours !== undefined ? { humidHours } : {}),
  ...(withAgronomy ? AgronomicMeasurementsMother.forecastStyle() : {}),
  ...(withRetiredDegreeDays ? { gdd: RETIRED_DEGREE_DAYS } : {})
});

export const buildForecastSnapshot = ({
  cell,
  coordinates,
  freshness,
  withAgronomy = false,
  withRetiredDegreeDays = false,
  humidHours,
  recentDays = [],
  timezone = SNAPSHOT_TIMEZONE,
  dayAnchor = Date.now(),
  stampedAt = Date.now()
}: ForecastSnapshotSeed): ForecastSnapshot => {
  const { generatedSecondsAgo, expiresInSeconds } = SNAPSHOT_WINDOWS[freshness];
  return {
    cell,
    coordinates,
    source: FORECAST_SOURCE,
    generatedAt: secondsFrom(stampedAt, -generatedSecondsAgo),
    expiresAt: secondsFrom(stampedAt, expiresInSeconds),
    stale: false,
    timezone,
    recentDays,
    days: Array.from({ length: OPEN_METEO_FORECAST_MAX_DAYS }, (_, offset) =>
      buildForecastSnapshotDay(civilDayFrom(dayAnchor, offset), {
        withAgronomy,
        withRetiredDegreeDays,
        ...(humidHours !== undefined ? { humidHours } : {})
      })
    )
  };
};
