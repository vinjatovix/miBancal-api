import { describe, expect, it } from '@jest/globals';

import { Coordinates } from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import { OpenMeteoForecastProvider } from '../../../../../src/Contexts/Weather/Forecast/infrastructure/OpenMeteoForecastProvider.js';
import { WeatherProviderUnavailableError } from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { fakeLogger } from '../../../shared/infrastructure/mailer/fakeLogger.js';
import {
  openMeteoForecastFixture,
  openMeteoForecastFixtureWithPastDays
} from '../../__fixtures__/loadOpenMeteoFixture.js';
import { openMeteoDailyBlock } from '../../__fixtures__/openMeteoResponses.js';

const FORECAST_URL = 'https://provider.test/v1/forecast';

const madrid = Coordinates.fromPrimitives({
  latitude: 40.4168,
  longitude: -3.7038
});

const jsonResponse = (payload: unknown): Response =>
  new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' }
  });

const buildProvider = (fetchFn: typeof fetch) =>
  new OpenMeteoForecastProvider({
    forecastUrl: FORECAST_URL,
    timeoutMs: 1000,
    logger: fakeLogger(),
    fetch: fetchFn
  });

describe('OpenMeteoForecastProvider', () => {
  it('requests metric units and the local timezone for the coordinate', async () => {
    let requestedUrl = '';
    const fetchFn = ((url: string) => {
      requestedUrl = url;
      return Promise.resolve(
        jsonResponse({
          daily: openMeteoDailyBlock({
            time: ['2026-11-20'],
            temperatureMax: [15.2],
            temperatureMin: [5.1],
            temperatureMean: [10],
            precipitationSum: [0]
          })
        })
      );
    }) as unknown as typeof fetch;

    await buildProvider(fetchFn).fetchForecast({
      coordinates: madrid,
      days: 7,
      pastDays: 0
    });

    expect(requestedUrl).toContain('temperature_unit=celsius');
    expect(requestedUrl).toContain('precipitation_unit=mm');
    expect(requestedUrl).toContain('timezone=auto');
    expect(requestedUrl).toContain('forecast_days=7');
    expect(requestedUrl).toContain('latitude=40.4168');
  });

  it('maps the payload and omits measurements the provider leaves out', async () => {
    const fetchFn = (() =>
      Promise.resolve(
        jsonResponse({
          daily: openMeteoDailyBlock({
            time: ['2026-11-20', '2026-11-21'],
            temperatureMax: [15.2, 16],
            temperatureMin: [5.1, null],
            precipitationSum: [0, null]
          })
        })
      )) as unknown as typeof fetch;

    const result = await buildProvider(fetchFn).fetchForecast({
      coordinates: madrid,
      days: 2,
      pastDays: 0
    });

    expect(result.days).toHaveLength(2);
    expect(result.days[0]).toEqual({
      date: '2026-11-20',
      temperature: { max: 15.2, min: 5.1 },
      precipitation: 0
    });
    expect(result.days[1]).toEqual({
      date: '2026-11-21',
      temperature: { max: 16 }
    });
  });

  it('raises a provider-unavailable error without leaking the endpoint on a server error', async () => {
    const fetchFn = (() =>
      Promise.resolve(
        new Response('', { status: 503 })
      )) as unknown as typeof fetch;
    const provider = buildProvider(fetchFn);

    const error = await provider
      .fetchForecast({ coordinates: madrid, days: 7, pastDays: 0 })
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(WeatherProviderUnavailableError);
    expect((error as Error).message).not.toContain(FORECAST_URL);
  });

  it('raises a provider-unavailable error when the request times out', async () => {
    const timeoutError = new Error('The operation was aborted due to timeout');
    timeoutError.name = 'TimeoutError';
    const fetchFn = (() =>
      Promise.reject(timeoutError)) as unknown as typeof fetch;
    const provider = buildProvider(fetchFn);

    const error = await provider
      .fetchForecast({ coordinates: madrid, days: 7, pastDays: 0 })
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(WeatherProviderUnavailableError);
  });

  it('requests the full daily and hourly variable lists in a single call', async () => {
    const requestedUrls: string[] = [];
    const fetchFn = ((url: string) => {
      requestedUrls.push(url);
      return Promise.resolve(jsonResponse(openMeteoForecastFixture()));
    }) as unknown as typeof fetch;

    await buildProvider(fetchFn).fetchForecast({
      coordinates: madrid,
      days: 7,
      pastDays: 0
    });

    expect(requestedUrls).toHaveLength(1);
    const query = new URL(requestedUrls[0] ?? '').searchParams;
    expect(query.get('daily')?.split(',').sort()).toEqual([
      'daylight_duration',
      'et0_fao_evapotranspiration',
      'leaf_wetness_probability_mean',
      'precipitation_hours',
      'precipitation_probability_max',
      'precipitation_probability_mean',
      'precipitation_probability_min',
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
      'soil_moisture_0_to_1cm',
      'soil_moisture_1_to_3cm',
      'soil_moisture_27_to_81cm',
      'soil_moisture_3_to_9cm',
      'soil_moisture_9_to_27cm',
      'soil_temperature_0cm',
      'soil_temperature_18cm',
      'soil_temperature_54cm',
      'soil_temperature_6cm'
    ]);
  });

  it('asks for the recent past days and returns them apart from the forecast', async () => {
    let requestedUrl = '';
    const fetchFn = ((url: string) => {
      requestedUrl = url;
      return Promise.resolve(
        jsonResponse(openMeteoForecastFixtureWithPastDays(7))
      );
    }) as unknown as typeof fetch;

    const result = await buildProvider(fetchFn).fetchForecast({
      coordinates: madrid,
      days: 3,
      pastDays: 7
    });

    expect(new URL(requestedUrl).searchParams.get('past_days')).toBe('7');
    expect(requestedUrl).toContain('forecast_days=3');
    expect(result.recentDays).toHaveLength(7);
    expect(result.days[0]?.date).toBe('2026-11-21');
  });
});
