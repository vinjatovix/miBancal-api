import { describe, expect, it } from '@jest/globals';

import { Coordinates } from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import { OpenMeteoArchiveProvider } from '../../../../../src/Contexts/Weather/History/infrastructure/OpenMeteoArchiveProvider.js';
import { WeatherProviderUnavailableError } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import { openMeteoArchiveFixture } from '../../__fixtures__/loadOpenMeteoFixture.js';

const ARCHIVE_URL = 'https://archive.test/v1/archive';

const madrid = Coordinates.fromPrimitives({
  latitude: 40.4168,
  longitude: -3.7038
});

const jsonResponse = (payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });

const buildProvider = (fetchFn: typeof fetch): OpenMeteoArchiveProvider =>
  new OpenMeteoArchiveProvider({
    archiveUrl: ARCHIVE_URL,
    timeoutMs: 1000,
    logger: fakeLogger(),
    fetch: fetchFn
  });

describe('OpenMeteoArchiveProvider', () => {
  it('requests the daily archive for the date range in metric units', async () => {
    let requestedUrl = '';
    const fetchFn = ((url: string) => {
      requestedUrl = url;
      return Promise.resolve(
        jsonResponse({
          daily: {
            time: ['2026-10-01'],
            temperature_2m_max: [18],
            temperature_2m_min: [7],
            precipitation_sum: [2]
          }
        })
      );
    }) as unknown as typeof fetch;

    const days = await buildProvider(fetchFn).fetchArchive({
      coordinates: madrid,
      from: '2026-10-01',
      to: '2026-10-07'
    });

    expect(requestedUrl).toContain('start_date=2026-10-01');
    expect(requestedUrl).toContain('end_date=2026-10-07');
    expect(requestedUrl).toContain('temperature_unit=celsius');
    expect(requestedUrl).toContain('timezone=auto');
    expect(days[0]).toEqual({
      date: '2026-10-01',
      temperature: { max: 18, min: 7 },
      precipitationTotal: 2
    });
  });

  it('omits measurements the archive leaves out', async () => {
    const fetchFn = (() =>
      Promise.resolve(
        jsonResponse({
          daily: {
            time: ['2026-10-02'],
            temperature_2m_max: [19],
            temperature_2m_min: [null],
            precipitation_sum: [null]
          }
        })
      )) as unknown as typeof fetch;

    const days = await buildProvider(fetchFn).fetchArchive({
      coordinates: madrid,
      from: '2026-10-02',
      to: '2026-10-02'
    });

    expect(days[0]).toEqual({ date: '2026-10-02', temperature: { max: 19 } });
  });

  it('raises a provider-unavailable error on a rate-limit response', async () => {
    const fetchFn = (() =>
      Promise.resolve(
        new Response('', { status: 429 })
      )) as unknown as typeof fetch;

    await expect(
      buildProvider(fetchFn).fetchArchive({
        coordinates: madrid,
        from: '2026-10-01',
        to: '2026-10-07'
      })
    ).rejects.toBeInstanceOf(WeatherProviderUnavailableError);
  });

  it('requests the full daily and hourly variable lists in a single call', async () => {
    const requestedUrls: string[] = [];
    const fetchFn = ((url: string) => {
      requestedUrls.push(url);
      return Promise.resolve(jsonResponse(openMeteoArchiveFixture()));
    }) as unknown as typeof fetch;

    await buildProvider(fetchFn).fetchArchive({
      coordinates: madrid,
      from: '2026-10-01',
      to: '2026-10-07'
    });

    expect(requestedUrls).toHaveLength(1);
    const query = new URL(requestedUrls[0] ?? '').searchParams;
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
});
