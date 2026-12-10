import { describe, expect, it } from '@jest/globals';

import { Coordinates } from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import type {
  ArchiveMeasurements,
  ArchiveRequest
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { OpenMeteoArchiveProvider } from '../../../../../src/Contexts/Weather/History/infrastructure/OpenMeteoArchiveProvider.js';
import {
  WeatherProviderRateLimitedError,
  WeatherProviderUnavailableError
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import {
  fakeLogger,
  loggedMessages,
  type FakeLogger
} from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { openMeteoArchiveFixture } from '../../__fixtures__/loadOpenMeteoFixture.js';
import { openMeteoDailyBlock } from '../../__fixtures__/openMeteoResponses.js';

const ARCHIVE_URL = 'https://archive.test/v1/archive';

const madrid = Coordinates.fromPrimitives({
  latitude: 40.4168,
  longitude: -3.7038
});

const request = (
  measurements: ArchiveMeasurements,
  from = '2026-10-01',
  to = '2026-10-07'
): ArchiveRequest => ({ coordinates: madrid, from, to, measurements });

const jsonResponse = (payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });

const buildProvider = (
  fetchFn: typeof fetch,
  logger: FakeLogger = fakeLogger()
): OpenMeteoArchiveProvider =>
  new OpenMeteoArchiveProvider({
    archiveUrl: ARCHIVE_URL,
    timeoutMs: 1000,
    logger,
    fetch: fetchFn
  });

const recordingFetch = (
  response: () => Response = () => jsonResponse(openMeteoArchiveFixture())
) => {
  const urls: string[] = [];
  const fetchFn = ((url: string) => {
    urls.push(url);
    return Promise.resolve(response());
  }) as unknown as typeof fetch;
  return { urls, fetchFn };
};

const queryOf = (url: string | undefined): URLSearchParams =>
  new URL(url ?? '').searchParams;

const rejectingFetch =
  (error: Error): typeof fetch =>
  () =>
    Promise.reject(error);

const respondingFetch =
  (response: () => Response): typeof fetch =>
  () =>
    Promise.resolve(response());

const namedError = (name: string): Error =>
  Object.assign(new Error(name), { name });

describe('OpenMeteoArchiveProvider', () => {
  it('requests the daily archive for the date range in metric units', async () => {
    const { urls, fetchFn } = recordingFetch(() =>
      jsonResponse({
        daily: openMeteoDailyBlock({
          time: ['2026-10-01'],
          temperatureMax: [18],
          temperatureMin: [7],
          precipitationSum: [2]
        })
      })
    );

    const days = await buildProvider(fetchFn).fetchArchive(
      request('agronomic')
    );

    expect(urls[0]).toContain('start_date=2026-10-01');
    expect(urls[0]).toContain('end_date=2026-10-07');
    expect(urls[0]).toContain('temperature_unit=celsius');
    expect(urls[0]).toContain('timezone=auto');
    expect(days[0]).toEqual({
      date: '2026-10-01',
      temperature: { max: 18, min: 7 },
      precipitationTotal: 2
    });
  });

  it('omits measurements the archive leaves out', async () => {
    const fetchFn = respondingFetch(() =>
      jsonResponse({
        daily: openMeteoDailyBlock({
          time: ['2026-10-02'],
          temperatureMax: [19],
          temperatureMin: [null],
          precipitationSum: [null]
        })
      })
    );

    const days = await buildProvider(fetchFn).fetchArchive(
      request('agronomic', '2026-10-02', '2026-10-02')
    );

    expect(days[0]).toEqual({ date: '2026-10-02', temperature: { max: 19 } });
  });

  it('requests the full daily and hourly variable lists for the agronomic scope', async () => {
    const { urls, fetchFn } = recordingFetch();

    await buildProvider(fetchFn).fetchArchive(request('agronomic'));

    expect(urls).toHaveLength(1);
    const query = queryOf(urls[0]);
    expect(query.get('daily')?.split(',').sort()).toEqual([
      'daylight_duration',
      'et0_fao_evapotranspiration',
      'precipitation_hours',
      'precipitation_sum',
      'relative_humidity_2m_max',
      'relative_humidity_2m_mean',
      'relative_humidity_2m_min',
      'shortwave_radiation_sum',
      'sunrise',
      'sunset',
      'sunshine_duration',
      'temperature_2m_max',
      'temperature_2m_mean',
      'temperature_2m_min',
      'vapour_pressure_deficit_max',
      'weather_code',
      'wind_gusts_10m_max',
      'wind_speed_10m_max'
    ]);
    expect(query.get('hourly')?.split(',').sort()).toEqual([
      'relative_humidity_2m',
      'soil_moisture_0_to_7cm',
      'soil_moisture_100_to_255cm',
      'soil_moisture_28_to_100cm',
      'soil_moisture_7_to_28cm',
      'soil_temperature_0_to_7cm',
      'soil_temperature_100_to_255cm',
      'soil_temperature_28_to_100cm',
      'soil_temperature_7_to_28cm'
    ]);
  });

  it('requests only temperature, precipitation and hourly humidity for the base scope', async () => {
    const { urls, fetchFn } = recordingFetch();

    await buildProvider(fetchFn).fetchArchive(request('base'));

    const query = queryOf(urls[0]);
    expect(query.get('daily')).toBe(
      'temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum'
    );
    expect(query.get('hourly')).toBe('relative_humidity_2m');
  });

  it.each(['agronomic', 'base'] as const)(
    'keeps the dates, units and local timezone for the %s scope',
    async (measurements) => {
      const { urls, fetchFn } = recordingFetch();

      await buildProvider(fetchFn).fetchArchive(request(measurements));

      const query = queryOf(urls[0]);
      expect(query.get('start_date')).toBe('2026-10-01');
      expect(query.get('end_date')).toBe('2026-10-07');
      expect(query.get('temperature_unit')).toBe('celsius');
      expect(query.get('precipitation_unit')).toBe('mm');
      expect(query.get('timezone')).toBe('auto');
    }
  );

  it.each([
    ['agronomic', 17.357],
    ['base', 6.429]
  ] as const)(
    'prices a 90-day %s request by the provider cost rule',
    (measurements, expected) => {
      const provider = buildProvider(recordingFetch().fetchFn);

      expect(
        provider.callCost(request(measurements, '2026-01-01', '2026-03-31'))
      ).toBeCloseTo(expected, 3);
    }
  );

  it('rejects a rate-limit response as a rate limit that is also an unavailability', async () => {
    const fetchFn = respondingFetch(() => new Response('', { status: 429 }));

    const failure = buildProvider(fetchFn).fetchArchive(request('agronomic'));

    await expect(failure).rejects.toBeInstanceOf(
      WeatherProviderRateLimitedError
    );
    await expect(failure).rejects.toBeInstanceOf(
      WeatherProviderUnavailableError
    );
  });

  it.each([
    [
      'a server error',
      respondingFetch(() => new Response('', { status: 500 }))
    ],
    ['a bad request', respondingFetch(() => new Response('', { status: 400 }))],
    [
      'an unreadable body',
      respondingFetch(() => new Response('not json', { status: 200 }))
    ],
    ['a timeout', rejectingFetch(namedError('TimeoutError'))],
    ['a network error', rejectingFetch(new TypeError('fetch failed'))]
  ])('rejects %s as an unavailability', async (_case, fetchFn) => {
    const failure = buildProvider(fetchFn).fetchArchive(request('agronomic'));

    await expect(failure).rejects.toBeInstanceOf(
      WeatherProviderUnavailableError
    );
    await expect(failure).rejects.not.toBeInstanceOf(
      WeatherProviderRateLimitedError
    );
  });

  it('never logs the request URL or its query string', async () => {
    const logger = fakeLogger();
    const { fetchFn } = recordingFetch(() => new Response('', { status: 429 }));

    await buildProvider(fetchFn, logger)
      .fetchArchive(request('base'))
      .catch(() => undefined);
    await buildProvider(recordingFetch().fetchFn, logger).fetchArchive(
      request('agronomic')
    );

    for (const message of loggedMessages(logger)) {
      expect(message).not.toContain(ARCHIVE_URL);
      expect(message).not.toContain('start_date=');
      expect(message).not.toContain('daily=');
    }
  });
});
