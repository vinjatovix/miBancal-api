import { describe, expect, it } from '@jest/globals';

import {
  Coordinates,
  GeographicCell
} from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import { ResolveCellForecast } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/ResolveCellForecast.js';
import {
  FORECAST_RECENT_PAST_DAYS,
  type WeatherForecast
} from '../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import {
  OPEN_METEO_FORECAST_MAX_DAYS,
  WeatherProviderUnavailableError
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { CacheRepositoryFake } from '../../../shared/__mocks__/CacheRepositoryFake.js';
import {
  fakeLogger,
  type FakeLogger
} from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { ForecastProviderFake } from '../__mocks__/ForecastProviderFake.js';
import { RegisterRequestedCellFake } from '../__mocks__/RegisterRequestedCellFake.js';
import { buildForecastSnapshot } from '../__seeders__/forecastSnapshotSeeder.js';

const TTL_SECONDS = 7200;
const GRACE_SECONDS = 86400;
const CELL = GeographicCell.fromCoordinates(
  Coordinates.fromPrimitives({ latitude: 40.4168, longitude: -3.7038 }),
  6
);
const CACHE_KEY = `weather:forecast:v5:${CELL.value}`;

type Fixture = {
  provider: ForecastProviderFake;
  cache: CacheRepositoryFake;
  registration: RegisterRequestedCellFake;
  logger: FakeLogger;
  resolve: ResolveCellForecast;
};

const fixture = (
  provider = new ForecastProviderFake(),
  registration = new RegisterRequestedCellFake()
): Fixture => {
  const cache = new CacheRepositoryFake();
  const logger = fakeLogger();

  return {
    provider,
    cache,
    registration,
    logger,
    resolve: new ResolveCellForecast({
      forecastProvider: provider,
      cacheRepository: cache,
      registerRequestedCell: registration.asUseCase(),
      weatherForecastTtlSeconds: TTL_SECONDS,
      weatherForecastStaleGraceSeconds: GRACE_SECONDS,
      logger
    })
  };
};

const seedCached = (
  cache: CacheRepositoryFake,
  freshness: 'fresh' | 'expiredWithinGrace'
): WeatherForecast => {
  const snapshot = buildForecastSnapshot({
    cell: CELL.value,
    coordinates: CELL.coordinates.toPrimitives(),
    freshness
  });
  cache.seed(CACHE_KEY, snapshot);
  return snapshot;
};

describe('ResolveCellForecast', () => {
  it('ignores a snapshot cached under the previous key and asks the provider', async () => {
    const { provider, cache, resolve } = fixture();
    cache.seed(
      `weather:forecast:v3:${CELL.value}`,
      buildForecastSnapshot({
        cell: CELL.value,
        coordinates: CELL.coordinates.toPrimitives(),
        freshness: 'fresh'
      })
    );

    await resolve.execute(CELL);

    expect(provider.calls).toBe(1);
  });

  it('returns a fresh cached forecast without asking the provider', async () => {
    const { provider, cache, resolve } = fixture();
    const cached = seedCached(cache, 'fresh');

    const forecast = await resolve.execute(CELL);

    expect(forecast).toEqual(cached);
    expect(provider.calls).toBe(0);
  });

  it('fetches the full forecast with its recent past days on a miss and caches it', async () => {
    const { provider, cache, resolve } = fixture();

    const forecast = await resolve.execute(CELL);

    expect(provider.requests[0]).toMatchObject({
      days: OPEN_METEO_FORECAST_MAX_DAYS,
      pastDays: FORECAST_RECENT_PAST_DAYS
    });
    expect(forecast.recentDays).toHaveLength(FORECAST_RECENT_PAST_DAYS);
    expect(cache.setMock).toHaveBeenCalledWith(
      CACHE_KEY,
      expect.objectContaining({ recentDays: forecast.recentDays }),
      TTL_SECONDS + GRACE_SECONDS
    );
  });

  it('asks the provider once for concurrent misses of one cell', async () => {
    const { provider, resolve } = fixture();

    await Promise.all([resolve.execute(CELL), resolve.execute(CELL)]);

    expect(provider.calls).toBe(1);
  });

  it('serves an expired cached forecast as stale when the provider is unavailable', async () => {
    const { cache, resolve } = fixture(
      new ForecastProviderFake().becomeUnavailable()
    );
    seedCached(cache, 'expiredWithinGrace');

    const forecast = await resolve.execute(CELL);

    expect(forecast.stale).toBe(true);
  });

  it('fails when the provider is unavailable and nothing is cached', async () => {
    const { resolve } = fixture(new ForecastProviderFake().becomeUnavailable());

    await expect(resolve.execute(CELL)).rejects.toBeInstanceOf(
      WeatherProviderUnavailableError
    );
  });

  it('registers the cell after a successful resolve', async () => {
    const { registration, resolve } = fixture();

    await resolve.execute(CELL);

    expect(registration.registered).toEqual([CELL.value]);
  });

  it('logs a failed registration as a warning with its cause, without failing', async () => {
    const { logger, resolve } = fixture(
      new ForecastProviderFake(),
      new RegisterRequestedCellFake().fail()
    );

    await expect(resolve.execute(CELL)).resolves.toBeDefined();
    expect(logger.warn).toHaveBeenCalledWith(
      'Could not register weather cell',
      expect.any(Error),
      { cell: CELL.value }
    );
  });
});
