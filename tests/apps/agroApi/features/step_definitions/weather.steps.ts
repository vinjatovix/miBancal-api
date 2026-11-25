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
import type {
  MongoDailyWeatherDocument,
  MongoWeatherCellDocument
} from '../../../../../src/Contexts/Weather/History/infrastructure/persistence/types/MongoWeatherDocuments.js';
import type { StoredAgronomicMeasurements } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { openMeteoForecastFixture } from '../../../../Contexts/Weather/__fixtures__/loadOpenMeteoFixture.js';
import {
  buildForecastSnapshot,
  type ForecastSnapshot,
  type ForecastSnapshotContents,
  type ForecastSnapshotFreshness
} from '../../../../Contexts/Weather/Forecast/__seeders__/forecastSnapshotSeeder.js';
import { buildWeatherDailyDocuments } from '../../../../Contexts/Weather/History/__seeders__/weatherDailySeeder.js';
import { AgronomicMeasurementsMother } from '../../../../Contexts/Weather/shared/domain/AgronomicMeasurementsMother.js';
import {
  currentResponse,
  prepareRequest,
  resetSuiteCache,
  sendConcurrently,
  suite,
  type AgroWorld
} from './utils/index.js';

type FetchInput = Parameters<typeof fetch>[0];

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

type WeatherDay = Record<string, unknown> & { date: string };

const weatherMock = {
  forecastCalls: 0,
  providerAvailable: true
};

const moonComparison: { forecastDays: WeatherDay[] } = { forecastDays: [] };

const HOURS_PER_DAY = 24;
const FORECAST_STUB_DAYS = 16;
const SITE_TIMEZONE = 'Europe/Madrid';
const CACHED_FORECAST_TTL_SECONDS = 86_400;

const resolveUrlString = (input: FetchInput): string => {
  if (typeof input === 'string') {
    return input;
  }
  if (input instanceof URL) {
    return input.toString();
  }
  return input.url;
};

type SeriesValue = number | string | null;

type Series = ReadonlyArray<SeriesValue> | undefined;

const forecastFixture = openMeteoForecastFixture();

const civilDayFromToday = (offset: number): string =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const shiftToDate = (
  value: SeriesValue | undefined,
  date: string
): SeriesValue =>
  typeof value === 'string'
    ? `${date}${value.slice(date.length)}`
    : (value ?? null);

const fixtureDayCount = (): number => forecastFixture.daily?.time?.length ?? 1;

const repeatDaily = (series: Series, dates: string[]) =>
  dates.map((date, index) =>
    shiftToDate(series?.[index % fixtureDayCount()], date)
  );

const repeatHourly = (series: Series, dates: string[]) =>
  dates.flatMap((_, dayIndex) =>
    Array.from(
      { length: HOURS_PER_DAY },
      (__, hour) =>
        series?.[(dayIndex % fixtureDayCount()) * HOURS_PER_DAY + hour] ?? null
    )
  );

const seriesOf = (
  block: Record<string, Series> | undefined,
  repeat: (series: Series) => SeriesValue[]
): Record<string, SeriesValue[]> =>
  Object.fromEntries(
    Object.entries(block ?? {})
      .filter(([identifier]) => identifier !== 'time')
      .map(([identifier, series]) => [identifier, repeat(series)])
  );

const mockForecastPayload = (latitude: number, longitude: number) => {
  const dates = Array.from({ length: FORECAST_STUB_DAYS }, (_, index) =>
    civilDayFromToday(index)
  );

  return {
    latitude,
    longitude,
    timezone: forecastFixture.timezone,
    daily: {
      time: dates,
      ...seriesOf(forecastFixture.daily, (series) => repeatDaily(series, dates))
    },
    hourly: {
      time: dates.flatMap((date) =>
        Array.from(
          { length: HOURS_PER_DAY },
          (_, hour) => `${date}T${String(hour).padStart(2, '0')}:00`
        )
      ),
      ...seriesOf(forecastFixture.hourly, (series) =>
        repeatHourly(series, dates)
      )
    }
  };
};

const cellOf = (latitude: number, longitude: number): string =>
  GeographicCell.fromCoordinates(
    Coordinates.fromPrimitives({ latitude, longitude }),
    6
  ).value;

const seedWeatherDaily = async (
  latitude: number,
  longitude: number,
  from: string,
  to: string,
  extra: { agronomy?: StoredAgronomicMeasurements; timezone?: string } = {}
): Promise<void> => {
  const docs = buildWeatherDailyDocuments({
    cell: cellOf(latitude, longitude),
    coordinates: { latitude, longitude },
    from,
    to,
    ...extra
  });

  if (docs.length > 0) {
    await suite()
      .client.db()
      .collection<MongoDailyWeatherDocument>('weather_daily')
      .insertMany(docs);
  }
};

const storeCachedForecast = async (
  snapshot: ForecastSnapshot
): Promise<void> => {
  const { container, appContainer } = suite();
  for (const current of new Set([container, appContainer])) {
    await current
      .resolve<CacheRepository>('cacheRepository')
      .set(
        `weather:forecast:v2:${snapshot.cell}`,
        snapshot,
        CACHED_FORECAST_TTL_SECONDS
      );
  }
};

const seedCachedForecast = (
  latitude: number,
  longitude: number,
  freshness: ForecastSnapshotFreshness,
  contents: ForecastSnapshotContents = {}
): Promise<void> =>
  storeCachedForecast(
    buildForecastSnapshot({
      cell: cellOf(latitude, longitude),
      coordinates: { latitude, longitude },
      freshness,
      ...contents
    })
  );

const RETIRED_DEGREE_DAYS_SNAPSHOT: ForecastSnapshotContents = {
  withAgronomy: true,
  withRetiredDegreeDays: true
};

const csvFields = (csv: string): string[] =>
  csv
    .split(',')
    .map((field) => field.trim())
    .filter((field) => field.length > 0);

const responseDays = async (world: AgroWorld): Promise<WeatherDay[]> => {
  const body = (await currentResponse(world)).body as { days?: WeatherDay[] };
  assert.isArray(body.days, 'Response body has no days');
  assert.isNotEmpty(body.days, 'Response body has no days to check');
  return body.days ?? [];
};

const layerRanges = (day: WeatherDay, field: string): string => {
  const layers = day[field] as Array<{ fromCm: number; toCm: number }>;
  assert.isArray(layers, `Day ${day.date} has no ${field}`);
  return layers.map(({ fromCm, toCm }) => `${fromCm}-${toCm}`).join(',');
};

const moonPhaseOn = (days: WeatherDay[], date: string): unknown =>
  (
    days.find((day) => day.date === date)?.moon as
      { phase?: number } | undefined
  )?.phase;

Before(() => {
  weatherMock.forecastCalls = 0;
  weatherMock.providerAvailable = true;
  moonComparison.forecastDays = [];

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
    await seedWeatherDaily(latitude, longitude, from, to);
  }
);

Given(
  'daily weather records with agronomic measurements exist for coordinates {float}, {float} from {string} to {string}',
  async function (
    this: AgroWorld,
    latitude: number,
    longitude: number,
    from: string,
    to: string
  ) {
    await seedWeatherDaily(latitude, longitude, from, to, {
      agronomy: AgronomicMeasurementsMother.stored(),
      timezone: SITE_TIMEZONE
    });
  }
);

Given(
  'daily weather records without soil moisture exist for coordinates {float}, {float} from {string} to {string}',
  async function (
    this: AgroWorld,
    latitude: number,
    longitude: number,
    from: string,
    to: string
  ) {
    const { soilMoisture: _soilMoisture, ...agronomy } =
      AgronomicMeasurementsMother.stored();
    await seedWeatherDaily(latitude, longitude, from, to, {
      agronomy,
      timezone: SITE_TIMEZONE
    });
  }
);

Given(
  'daily weather records with agronomic measurements exist for coordinates {float}, {float} for today',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    const today = civilDayFromToday(0);
    await seedWeatherDaily(latitude, longitude, today, today, {
      agronomy: AgronomicMeasurementsMother.stored(),
      timezone: SITE_TIMEZONE
    });
  }
);

Given('the shared cache is flushed', function (this: AgroWorld) {
  resetSuiteCache();
});

Given(
  'a cached weather forecast exists for coordinates {float}, {float} that is expired but within grace',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    await seedCachedForecast(latitude, longitude, 'expiredWithinGrace');
  }
);

Given(
  'a cached weather forecast holding the retired degree-day figure exists for coordinates {float}, {float}',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    await seedCachedForecast(
      latitude,
      longitude,
      'fresh',
      RETIRED_DEGREE_DAYS_SNAPSHOT
    );
  }
);

Given(
  'a cached weather forecast holding the retired degree-day figure exists for coordinates {float}, {float} that is expired but within grace',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    await seedCachedForecast(
      latitude,
      longitude,
      'expiredWithinGrace',
      RETIRED_DEGREE_DAYS_SNAPSHOT
    );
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

When(
  'I request moon data for today from the forecast and the history of coordinates {float}, {float}',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    const today = civilDayFromToday(0);
    const coordinates = `latitude=${latitude}&longitude=${longitude}`;

    prepareRequest(this, {
      method: 'GET',
      route: `/api/v1/weather/forecast?${coordinates}&days=3&variables=moon`,
      role: 'user'
    });
    moonComparison.forecastDays = await responseDays(this);

    prepareRequest(this, {
      method: 'GET',
      route: `/api/v1/weather/history?${coordinates}&from=${today}&to=${today}&variables=moon`,
      role: 'user'
    });
  }
);

Then(
  'each day should hold exactly the fields {string}',
  async function (this: AgroWorld, fields: string) {
    for (const day of await responseDays(this)) {
      assert.sameMembers(
        Object.keys(day),
        csvFields(fields),
        `Day ${day.date}`
      );
    }
  }
);

Then(
  'every day should hold the fields {string}',
  async function (this: AgroWorld, fields: string) {
    for (const day of await responseDays(this)) {
      for (const field of csvFields(fields)) {
        assert.property(day, field, `Day ${day.date} lacks ${field}`);
      }
    }
  }
);

Then(
  'no day should hold the fields {string}',
  async function (this: AgroWorld, fields: string) {
    for (const day of await responseDays(this)) {
      for (const field of csvFields(fields)) {
        assert.notProperty(day, field, `Day ${day.date} holds ${field}`);
      }
    }
  }
);

Then(
  'the history should report no uncovered days',
  async function (this: AgroWorld) {
    const body = (await currentResponse(this)).body as {
      uncovered?: unknown[];
    };
    assert.deepEqual(body.uncovered, [], 'History reports uncovered days');
  }
);

Then(
  'the history should hold {int} days',
  async function (this: AgroWorld, count: number) {
    assert.lengthOf(await responseDays(this), count);
  }
);

Then(
  'the days from {string} to {string} should hold exactly the fields {string}',
  async function (this: AgroWorld, from: string, to: string, fields: string) {
    const inRange = (await responseDays(this)).filter(
      ({ date }) => date >= from && date <= to
    );
    assert.isNotEmpty(inRange, `No day between ${from} and ${to}`);
    for (const day of inRange) {
      assert.sameMembers(
        Object.keys(day),
        csvFields(fields),
        `Day ${day.date}`
      );
    }
  }
);

const registeredCellCount = (
  latitude: number,
  longitude: number
): Promise<number> =>
  suite()
    .client.db()
    .collection<MongoWeatherCellDocument>('weather_cells')
    .countDocuments({ _id: cellOf(latitude, longitude) });

Then(
  'a weather cell is registered for coordinates {float}, {float}',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    assert.strictEqual(await registeredCellCount(latitude, longitude), 1);
  }
);

Then(
  'no weather cell is registered for coordinates {float}, {float}',
  async function (this: AgroWorld, latitude: number, longitude: number) {
    assert.strictEqual(await registeredCellCount(latitude, longitude), 0);
  }
);

Then(
  'every day should have {string} layers {string}',
  async function (this: AgroWorld, field: string, ranges: string) {
    for (const day of await responseDays(this)) {
      assert.strictEqual(layerRanges(day, field), ranges, `Day ${day.date}`);
    }
  }
);

Then(
  'the first day should have {string} equal to {float}',
  async function (this: AgroWorld, field: string, expected: number) {
    const [first] = await responseDays(this);
    assert.strictEqual(first?.[field], expected);
  }
);

Then(
  'the moon phase for today should be equal on the forecast and the history',
  async function (this: AgroWorld) {
    const today = civilDayFromToday(0);
    const forecastPhase = moonPhaseOn(moonComparison.forecastDays, today);
    const historyPhase = moonPhaseOn(await responseDays(this), today);

    assert.isNumber(forecastPhase, 'Forecast has no moon phase for today');
    assert.strictEqual(historyPhase, forecastPhase);
  }
);
