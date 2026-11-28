import { describe, expect, it, jest } from '@jest/globals';

import type { CacheRepository } from '../../../../../src/Contexts/shared/application/cache/index.js';
import { GetForecast } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/GetForecast.js';
import { ResolveCellForecast } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/ResolveCellForecast.js';
import type {
  ForecastProvider,
  WeatherForecast
} from '../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import type { RegisterRequestedCell } from '../../../../../src/Contexts/Weather/History/application/useCases/RegisterRequestedCell.js';
import { WeatherProviderUnavailableError } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { LunarEphemerisFake } from '../../__mocks__/LunarEphemerisFake.js';
import { AgronomicMeasurementsMother } from '../../shared/domain/AgronomicMeasurementsMother.js';

const CELL_KEY = 'weather:forecast:v4:ezjmgt';
const coordinates = { latitude: 40.4168, longitude: -3.7038 };

const seededForecast = (expiresAt: string): WeatherForecast => ({
  cell: 'ezjmgt',
  coordinates: { latitude: 40.416, longitude: -3.708 },
  source: 'open-meteo',
  generatedAt: '2026-11-20T00:00:00.000Z',
  expiresAt,
  stale: false,
  recentDays: [],
  days: Array.from({ length: 16 }, (_, index) => ({
    date: `2026-11-${String(20 + index).padStart(2, '0')}`,
    temperature: { min: 5, max: 15 },
    ...AgronomicMeasurementsMother.forecastStyle()
  }))
});

const buildCache = (seed?: WeatherForecast): CacheRepository => {
  const store = new Map<string, unknown>();
  if (seed) {
    store.set(CELL_KEY, seed);
  }
  return {
    get: <T>(key: string): Promise<T | null> =>
      Promise.resolve((store.get(key) as T | undefined) ?? null),
    set: (key: string, value: unknown): Promise<void> => {
      store.set(key, value);
      return Promise.resolve();
    },
    delete: (): Promise<void> => Promise.resolve(),
    bumpGeneration: (): Promise<void> => Promise.resolve(),
    currentGeneration: (): Promise<number> => Promise.resolve(0)
  };
};

const buildUnavailableProvider = () => {
  const fetchForecast = jest.fn((): Promise<never> =>
    Promise.reject(new WeatherProviderUnavailableError())
  );
  return { fetchForecast };
};

const registerRequestedCell = (): RegisterRequestedCell =>
  ({
    execute: jest.fn((): Promise<void> => Promise.resolve())
  }) as unknown as RegisterRequestedCell;

const buildUseCase = (
  cache: CacheRepository,
  provider: ForecastProvider
): GetForecast =>
  new GetForecast({
    resolveCellForecast: new ResolveCellForecast({
      forecastProvider: provider,
      cacheRepository: cache,
      registerRequestedCell: registerRequestedCell(),
      weatherForecastTtlSeconds: 7200,
      weatherForecastStaleGraceSeconds: 86400,
      logger: fakeLogger()
    }),
    weatherGeohashPrecision: 6,
    lunarEphemeris: new LunarEphemerisFake()
  });

describe('GetForecast stale policy', () => {
  it('serves a cached forecast as fresh within its TTL', async () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const provider = buildUnavailableProvider();
    const getForecast = buildUseCase(
      buildCache(seededForecast(future)),
      provider
    );

    const forecast = await getForecast.execute({ ...coordinates, days: 7 });

    expect(forecast.stale).toBe(false);
    expect(provider.fetchForecast).not.toHaveBeenCalled();
  });

  it('serves a cached forecast as stale when expired but the provider is unavailable', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const provider = buildUnavailableProvider();
    const getForecast = buildUseCase(
      buildCache(seededForecast(past)),
      provider
    );

    const forecast = await getForecast.execute({ ...coordinates, days: 7 });

    expect(forecast.stale).toBe(true);
    expect(provider.fetchForecast).toHaveBeenCalledTimes(1);
  });

  it('serves the enriched snapshot when falling back to a stale forecast', async () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    const getForecast = buildUseCase(
      buildCache(seededForecast(past)),
      buildUnavailableProvider()
    );

    const forecast = await getForecast.execute({
      ...coordinates,
      days: 7,
      variables: new Set(['et0', 'soilTemperature'])
    });

    expect(forecast.stale).toBe(true);
    expect(forecast.days[0]?.et0).toBeDefined();
    expect(forecast.days[0]?.soilTemperature).toHaveLength(4);
  });

  it('fails when nothing is servable and the provider is unavailable', async () => {
    const getForecast = buildUseCase(buildCache(), buildUnavailableProvider());

    await expect(
      getForecast.execute({ ...coordinates, days: 7 })
    ).rejects.toBeInstanceOf(WeatherProviderUnavailableError);
  });
});
