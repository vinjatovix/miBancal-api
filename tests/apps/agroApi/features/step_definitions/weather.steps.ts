import { After, Before, Given, Then, When } from '@cucumber/cucumber';
import { asValue } from 'awilix';
import { assert } from 'chai';

import type { CacheRepository } from '../../../../../src/Contexts/shared/application/cache/index.js';
import {
  Coordinates,
  GeographicCell
} from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import {
  InMemoryCache,
  ResilientCache
} from '../../../../../src/Contexts/shared/infrastructure/cache/index.js';
import {
  resetSuiteCache,
  sendConcurrently,
  suite,
  type AgroWorld
} from './utils/index.js';

type FetchInput = Parameters<typeof fetch>[0];

type WeatherDailyDoc = {
  _id: string;
  cell: string;
  date: string;
  coordinates: { latitude: number; longitude: number };
  temperature: { min: number; max: number; mean: number };
  precipitationTotal: number;
  source: string;
  capturedAt: Date;
};

const originalFetch = globalThis.fetch;

const cacheFallbackState: {
  originalRepository?: CacheRepository | undefined;
} = {};

const failingPrimary: CacheRepository = {
  get: () => Promise.reject(new Error('Redis connection refused')),
  set: () => Promise.reject(new Error('Redis connection refused')),
  delete: () => Promise.reject(new Error('Redis connection refused')),
  bumpGeneration: () => Promise.reject(new Error('Redis connection refused')),
  currentGeneration: () => Promise.reject(new Error('Redis connection refused'))
};

const weatherMock = {
  forecastCalls: 0,
  providerAvailable: true
};

const resolveUrlString = (input: FetchInput): string => {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
};

const mockForecastPayload = (latitude: number, longitude: number) => {
  const dates = Array.from({ length: 16 }, (_, index) => {
    const day = new Date(Date.now() + index * 86_400_000);
    return day.toISOString().slice(0, 10);
  });

  return {
    latitude,
    longitude,
    daily: {
      time: dates,
      temperature_2m_min: dates.map((_, index) => 5 + (index % 4)),
      temperature_2m_max: dates.map((_, index) => 15 + (index % 4)),
      temperature_2m_mean: dates.map((_, index) => 10 + (index % 4)),
      precipitation_sum: dates.map((_, index) => (index % 3 === 0 ? 1.5 : 0))
    }
  };
};

Before(() => {
  weatherMock.forecastCalls = 0;
  weatherMock.providerAvailable = true;

  globalThis.fetch = async (
    input: FetchInput,
    init?: RequestInit
  ): Promise<Response> => {
    const urlString = resolveUrlString(input);

    if (urlString.includes('open-meteo.com')) {
      if (!weatherMock.providerAvailable) {
        return new Response(
          JSON.stringify({ error: true, reason: 'Service Unavailable' }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          }
        );
      }

      if (urlString.includes('/v1/forecast')) {
        weatherMock.forecastCalls++;
        const parsedUrl = new URL(urlString);
        const lat = Number(parsedUrl.searchParams.get('latitude') ?? 40.4168);
        const lon = Number(parsedUrl.searchParams.get('longitude') ?? -3.7038);
        return new Response(JSON.stringify(mockForecastPayload(lat, lon)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
    }

    return originalFetch(input, init);
  };
});

After(() => {
  globalThis.fetch = originalFetch;

  if (cacheFallbackState.originalRepository !== undefined) {
    const { container, appContainer } = suite();
    for (const current of new Set([container, appContainer])) {
      current.register({
        cacheRepository: asValue(cacheFallbackState.originalRepository)
      });
    }
    cacheFallbackState.originalRepository = undefined;
  }
});

Given('upstream weather forecast provider is monitored', function () {
  weatherMock.forecastCalls = 0;
});

Given(
  'daily weather records exist for coordinates {float}, {float} from {string} to {string}',
  async function (
    this: AgroWorld,
    latitude: number,
    longitude: number,
    from: string,
    to: string
  ) {
    const coords = Coordinates.fromPrimitives({ latitude, longitude });
    const cell = GeographicCell.fromCoordinates(coords, 6).value;
    const db = suite().client.db();

    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toDate = new Date(`${to}T00:00:00.000Z`);
    const docs: WeatherDailyDoc[] = [];

    for (
      let current = new Date(fromDate);
      current <= toDate;
      current.setUTCDate(current.getUTCDate() + 1)
    ) {
      const dateStr = current.toISOString().slice(0, 10);
      docs.push({
        _id: `${cell}:${dateStr}`,
        cell,
        date: dateStr,
        coordinates: { latitude, longitude },
        temperature: { min: 8, max: 18, mean: 13 },
        precipitationTotal: 1.2,
        source: 'archive',
        capturedAt: new Date()
      });
    }

    if (docs.length > 0) {
      await db.collection<WeatherDailyDoc>('weather_daily').insertMany(docs);
    }
  }
);

Given('the shared cache is flushed', function (this: AgroWorld) {
  resetSuiteCache();
});

Given(
  'a cached weather forecast exists for coordinates {float}, {float} that is expired but within grace',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    const coords = Coordinates.fromPrimitives({ latitude, longitude });
    const cell = GeographicCell.fromCoordinates(coords, 6).value;

    const now = Date.now();
    const forecast = {
      cell,
      coordinates: { latitude, longitude },
      source: 'open-meteo',
      generatedAt: new Date(now - 10_000 * 1000).toISOString(),
      expiresAt: new Date(now - 1_000 * 1000).toISOString(),
      stale: false,
      days: Array.from({ length: 16 }, (_, index) => ({
        date: new Date(now + index * 86_400_000).toISOString().slice(0, 10),
        temperature: { min: 10, max: 20, mean: 15 },
        precipitation: 0.5
      }))
    };

    const { container, appContainer } = suite();
    for (const current of new Set([container, appContainer])) {
      const cache = current.resolve<{
        set: (key: string, value: unknown, ttl: number) => Promise<void>;
      }>('cacheRepository');
      await cache.set(`weather:forecast:${cell}`, forecast, 86400);
    }
  }
);

Given('the upstream weather provider is unavailable', function () {
  weatherMock.providerAvailable = false;
});

Given(
  'the cache repository is using in-memory fallback',
  function (this: AgroWorld) {
    const { container, appContainer } = suite();
    for (const current of new Set([container, appContainer])) {
      cacheFallbackState.originalRepository ??=
        current.resolve<CacheRepository>('cacheRepository');

      const fallback = new InMemoryCache({
        maxEntries: 1000,
        defaultTtlSeconds: 30
      });
      const resilient = new ResilientCache({
        primary: failingPrimary,
        fallback,
        logger: current.resolve('logger'),
        timeoutMs: 50,
        fallbackTtlSeconds: 30
      });

      current.register({
        cacheRepository: asValue(resilient)
      });
    }
  }
);

When(
  'I send {int} concurrent GET user requests to {string}',
  async function (this: AgroWorld, count: number, route: string) {
    const [path, query] = route.split('?');
    await sendConcurrently(this, count, {
      method: 'GET',
      route: path ?? route,
      role: 'user',
      ...(query !== undefined ? { query } : {})
    });
  }
);

Then(
  'all concurrent responses should have status {int}',
  function (this: AgroWorld, status: number) {
    const responses = this.responses ?? [];
    assert.isAbove(responses.length, 0, 'No concurrent responses recorded');
    for (const response of responses) {
      assert.strictEqual(response.status, status);
    }
  }
);

Then(
  'all concurrent responses should have the same body',
  function (this: AgroWorld) {
    const responses = this.responses ?? [];
    assert.isAbove(responses.length, 0, 'No concurrent responses recorded');
    const first = responses[0];
    assert.isDefined(first);
    const firstBody = JSON.stringify(first?.body);
    for (const response of responses.slice(1)) {
      assert.strictEqual(JSON.stringify(response.body), firstBody);
    }
  }
);

Then(
  'exactly {int} upstream weather forecast call was made',
  function (expected: number) {
    assert.strictEqual(weatherMock.forecastCalls, expected);
  }
);

Then(
  'exactly {int} upstream weather forecast calls were made',
  function (expected: number) {
    assert.strictEqual(weatherMock.forecastCalls, expected);
  }
);
