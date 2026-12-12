import { assert } from 'chai';

import type { CacheRepository } from '../../../../../../src/Contexts/shared/application/cache/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../../src/Contexts/shared/domain/spatial/index.js';
import type { MongoClimatologyDocument } from '../../../../../../src/Contexts/Weather/Climatology/infrastructure/persistence/types/MongoClimatologyDocument.js';
import { toCellClimatologyDocument } from '../../../../../../src/Contexts/Weather/Climatology/mappers/cellClimatologyDocument.js';
import type { WeatherForecastDay } from '../../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import type { MongoDailyWeatherDocument } from '../../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import {
  dailyWeatherSample,
  type DailyWeatherSample,
  type StoredAgronomicMeasurements
} from '../../../../../../src/Contexts/Weather/shared/domain/index.js';
import { CellClimatologyMother } from '../../../../../Contexts/Weather/Climatology/domain/CellClimatologyMother.js';
import {
  buildForecastSnapshot,
  type ForecastSnapshot
} from '../../../../../Contexts/Weather/Forecast/__seeders__/forecastSnapshotSeeder.js';
import { buildWeatherDailyDocuments } from '../../../../../Contexts/Weather/History/__seeders__/weatherDailySeeder.js';
import { suite, suiteNow } from './suite.js';
import type { AgroWorld } from './world.js';

const CACHED_FORECAST_TTL_SECONDS = 86_400;

export type DailyTemperatures = { min: number; max: number };

export type SiteCoordinates = { latitude: number; longitude: number };

const sitesOf = new WeakMap<AgroWorld, Map<string, SiteCoordinates>>();

export const rememberSiteCoordinates = (
  world: AgroWorld,
  siteName: string,
  coordinates: SiteCoordinates
): void => {
  const sites = sitesOf.get(world) ?? new Map<string, SiteCoordinates>();
  sites.set(siteName, coordinates);
  sitesOf.set(world, sites);
};

export const siteCoordinatesOf = (
  world: AgroWorld,
  siteName: string
): SiteCoordinates => {
  const coordinates = sitesOf.get(world)?.get(siteName);
  if (coordinates === undefined) {
    assert.fail(`Site ${siteName} has no coordinates`);
  }
  return coordinates;
};

export const cellOf = (latitude: number, longitude: number): string =>
  GeographicCell.fromCoordinates(
    Coordinates.fromPrimitives({ latitude, longitude }),
    6
  ).value;

export const storeWeatherDailyDocuments = async (
  documents: readonly MongoDailyWeatherDocument[]
): Promise<void> => {
  if (documents.length > 0) {
    await suite()
      .client.db()
      .collection<MongoDailyWeatherDocument>('weather_daily')
      .insertMany([...documents]);
  }
};

export const seedWeatherDaily = async (
  latitude: number,
  longitude: number,
  from: string,
  to: string,
  extra: {
    agronomy?: StoredAgronomicMeasurements;
    timezone?: string;
    temperatures?: DailyTemperatures;
  } = {}
): Promise<void> => {
  const { temperatures, ...seed } = extra;
  const documents = buildWeatherDailyDocuments({
    cell: cellOf(latitude, longitude),
    coordinates: { latitude, longitude },
    from,
    to,
    ...seed
  });

  await storeWeatherDailyDocuments(
    temperatures === undefined
      ? documents
      : documents.map((document) => ({
          ...document,
          temperature: {
            ...temperatures,
            mean: (temperatures.min + temperatures.max) / 2
          }
        }))
  );
};

export const storeCachedForecast = async (
  snapshot: ForecastSnapshot
): Promise<void> => {
  const { container, appContainer } = suite();
  await Promise.all(
    Array.from(new Set([container, appContainer]), (current) =>
      current
        .resolve<CacheRepository>('cacheRepository')
        .set(
          `weather:forecast:v5:${snapshot.cell}`,
          snapshot,
          CACHED_FORECAST_TTL_SECONDS
        )
    )
  );
};

export const storeTypicalTemperatures = async (
  { latitude, longitude }: SiteCoordinates,
  { min, max }: DailyTemperatures
): Promise<void> => {
  const climatology = CellClimatologyMother.computed({
    cell: cellOf(latitude, longitude),
    min,
    max
  });

  await suite()
    .client.db()
    .collection<MongoClimatologyDocument>('weather_climatology')
    .insertOne(toCellClimatologyDocument(climatology));
};

export type DayMeasurements = {
  date: string;
  mean?: number;
  humidHours?: number;
  precipitation?: number;
};

export type StoredDayMeasurements = DayMeasurements & { mean: number };

const DAILY_SPREAD = 5;

const temperatureAround = (
  mean: number | undefined
): { min: number; max: number; mean: number } | undefined =>
  mean === undefined
    ? undefined
    : { min: mean - DAILY_SPREAD, max: mean + DAILY_SPREAD, mean };

const storedMeasurements = ({
  mean,
  humidHours,
  precipitation
}: StoredDayMeasurements): {
  temperature: { min: number; max: number; mean: number };
  humidHours?: number;
  precipitationTotal?: number;
} => ({
  temperature: { min: mean - DAILY_SPREAD, max: mean + DAILY_SPREAD, mean },
  ...(humidHours !== undefined && { humidHours }),
  ...(precipitation !== undefined && { precipitationTotal: precipitation })
});

export const storeDailyWeather = async (
  coordinates: SiteCoordinates,
  days: readonly StoredDayMeasurements[]
): Promise<void> => {
  const cell = cellOf(coordinates.latitude, coordinates.longitude);

  await storeWeatherDailyDocuments(
    days.flatMap((day) =>
      buildWeatherDailyDocuments({
        cell,
        coordinates,
        from: day.date,
        to: day.date
      }).map(({ precipitationTotal: _seeded, ...document }) => ({
        ...document,
        ...storedMeasurements(day)
      }))
    )
  );
};

const recentSample = ({
  date,
  mean,
  humidHours,
  precipitation
}: DayMeasurements): DailyWeatherSample =>
  dailyWeatherSample(date, {
    ...temperatureAround(mean),
    humidHours,
    precipitation
  });

const forecastDay = ({
  date,
  mean,
  humidHours,
  precipitation
}: DayMeasurements): WeatherForecastDay => ({
  date,
  temperature: temperatureAround(mean) ?? {},
  ...(humidHours !== undefined && { humidHours }),
  ...(precipitation !== undefined && { precipitation })
});

export const storeForecastWeather = async (
  coordinates: SiteCoordinates,
  {
    recentDays,
    days
  }: {
    recentDays: readonly DayMeasurements[];
    days: readonly DayMeasurements[];
  }
): Promise<void> => {
  const snapshot = buildForecastSnapshot({
    cell: cellOf(coordinates.latitude, coordinates.longitude),
    coordinates,
    freshness: 'fresh',
    timezone: 'UTC',
    dayAnchor: suiteNow().getTime(),
    recentDays: recentDays.map(recentSample)
  });

  await storeCachedForecast({ ...snapshot, days: days.map(forecastDay) });
};
