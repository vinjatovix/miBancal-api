import type { CacheRepository } from '../../../../../../src/Contexts/shared/application/cache/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../../src/Contexts/shared/domain/spatial/index.js';
import type { MongoDailyWeatherDocument } from '../../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import type { StoredAgronomicMeasurements } from '../../../../../../src/Contexts/Weather/shared/domain/index.js';
import type { ForecastSnapshot } from '../../../../../Contexts/Weather/Forecast/__seeders__/forecastSnapshotSeeder.js';
import { buildWeatherDailyDocuments } from '../../../../../Contexts/Weather/History/__seeders__/weatherDailySeeder.js';
import { suite } from './suite.js';

const CACHED_FORECAST_TTL_SECONDS = 86_400;

export type DailyTemperatures = { min: number; max: number };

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
          `weather:forecast:v3:${snapshot.cell}`,
          snapshot,
          CACHED_FORECAST_TTL_SECONDS
        )
    )
  );
};
