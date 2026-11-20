import { describe, expect, it, jest } from '@jest/globals';

import type { CacheRepository } from '../../../../../src/Contexts/shared/application/cache/index.js';
import { GetForecast } from '../../../../../src/Contexts/Weather/Forecast/application/useCases/GetForecast.js';
import type {
  ForecastProvider,
  ProviderForecast
} from '../../../../../src/Contexts/Weather/Forecast/domain/index.js';
import type { RegisterRequestedCell } from '../../../../../src/Contexts/Weather/History/application/useCases/RegisterRequestedCell.js';
import { CoordinatesRequiredError } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';

const registerRequestedCell = (): RegisterRequestedCell =>
  ({
    execute: jest.fn((): Promise<void> => Promise.resolve())
  }) as unknown as RegisterRequestedCell;

const buildCache = (): CacheRepository => {
  const store = new Map<string, unknown>();
  return {
    get: <T>(key: string): Promise<T | null> =>
      Promise.resolve((store.get(key) as T | undefined) ?? null),
    set: (key: string, value: unknown): Promise<void> => {
      store.set(key, value);
      return Promise.resolve();
    },
    delete: (key: string): Promise<void> => {
      store.delete(key);
      return Promise.resolve();
    },
    bumpGeneration: (): Promise<void> => Promise.resolve(),
    currentGeneration: (): Promise<number> => Promise.resolve(0)
  };
};

const providerDays = (): ProviderForecast['days'] =>
  Array.from({ length: 16 }, (_, index) => ({
    date: `2026-11-${String(20 + index).padStart(2, '0')}`,
    temperature: { min: 5 + index, max: 15 + index },
    precipitation: index
  }));

const buildProvider = () => {
  const fetchForecast = jest.fn((): Promise<ProviderForecast> =>
    Promise.resolve({
      coordinates: { latitude: 40.4, longitude: -3.7 },
      days: providerDays()
    })
  );
  return { fetchForecast };
};

const buildUseCase = (
  provider: ForecastProvider,
  cache: CacheRepository
): GetForecast =>
  new GetForecast({
    forecastProvider: provider,
    cacheRepository: cache,
    registerRequestedCell: registerRequestedCell(),
    weatherForecastTtlSeconds: 7200,
    weatherForecastStaleGraceSeconds: 86400,
    weatherGeohashPrecision: 6,
    logger: fakeLogger()
  });

describe('GetForecast', () => {
  it('fetches a cold cell from the provider once and serves the requested horizon', async () => {
    const provider = buildProvider();
    const getForecast = buildUseCase(provider, buildCache());

    const forecast = await getForecast.execute({
      latitude: 40.4168,
      longitude: -3.7038,
      days: 7
    });

    expect(provider.fetchForecast).toHaveBeenCalledTimes(1);
    expect(forecast.days).toHaveLength(7);
    expect(forecast.stale).toBe(false);
    expect(forecast.source).toBe('open-meteo');
  });

  it('serves a nearby coordinate in the same cell from cache without another provider call', async () => {
    const provider = buildProvider();
    const cache = buildCache();
    const getForecast = buildUseCase(provider, cache);

    await getForecast.execute({
      latitude: 40.4168,
      longitude: -3.7038,
      days: 7
    });
    const second = await getForecast.execute({
      latitude: 40.4171,
      longitude: -3.7035,
      days: 5
    });

    expect(provider.fetchForecast).toHaveBeenCalledTimes(1);
    expect(second.days).toHaveLength(5);
  });

  it('rejects a request without coordinates before calling the provider', async () => {
    const provider = buildProvider();
    const getForecast = buildUseCase(provider, buildCache());

    await expect(getForecast.execute({ days: 7 })).rejects.toBeInstanceOf(
      CoordinatesRequiredError
    );
    expect(provider.fetchForecast).not.toHaveBeenCalled();
  });
});
