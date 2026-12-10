import { describe, expect, it } from '@jest/globals';

import { mapOpenMeteoForecast } from '../../../../../src/Contexts/Weather/Forecast/mappers/openMeteoForecastMapper.js';
import {
  openMeteoForecastFixture,
  openMeteoForecastFixtureWithPastDays
} from '../../__fixtures__/loadOpenMeteoFixture.js';
import {
  openMeteoDailyBlock,
  openMeteoHourlyBlock
} from '../../__fixtures__/openMeteoResponses.js';

const MADRID = { latitude: 40.4168, longitude: -3.7038 };

const mapFixture = () =>
  mapOpenMeteoForecast(openMeteoForecastFixture(), MADRID);

const PROVIDER_IDENTIFIER =
  /_fao_|soil_temperature_|soil_moisture_|_2m_|_10m_|probability_|duration/;

describe('mapOpenMeteoForecast', () => {
  it('captures the timezone reported by the provider', () => {
    expect(mapFixture().timezone).toBe('Europe/Madrid');
  });

  it('maps every daily measurement to its neutral field', () => {
    const [first] = mapFixture().days;

    expect(first).toStrictEqual({
      date: '2026-11-21',
      temperature: { min: 10, max: 13.7, mean: 11.6 },
      precipitation: 2.6,
      humidHours: 6,
      et0: 0.69,
      vpd: { max: 0.47 },
      soilTemperature: [
        { fromCm: 0, toCm: 0, mean: 11.517 },
        { fromCm: 6, toCm: 6, mean: 11.838 },
        { fromCm: 18, toCm: 18, mean: 12.596 },
        { fromCm: 54, toCm: 54, mean: 14.792 }
      ],
      soilMoisture: [
        { fromCm: 0, toCm: 1, mean: 0.264 },
        { fromCm: 1, toCm: 3, mean: 0.263 },
        { fromCm: 3, toCm: 9, mean: 0.26 },
        { fromCm: 9, toCm: 27, mean: 0.258 },
        { fromCm: 27, toCm: 81, mean: 0.238 }
      ],
      photoperiod: {
        daylightSeconds: 35142.56,
        sunshineSeconds: 0,
        sunrise: '2026-11-21T08:07',
        sunset: '2026-11-21T17:53'
      },
      relativeHumidity: { min: 70, max: 92, mean: 81 },
      precipitationProbability: { min: 5, max: 78, mean: 30 },
      precipitationHours: 6,
      wind: { speedMax: 5.4, gustsMax: 13 },
      solarRadiation: { shortwaveSum: 3.96 },
      weatherCode: 80,
      leafWetness: { probabilityMean: 50 }
    });
  });

  it('omits a daily value the provider leaves out instead of returning null', () => {
    const third = mapFixture().days[2];

    expect(third).not.toHaveProperty('et0');
    expect(JSON.stringify(mapFixture())).not.toContain('null');
  });

  it('keeps the day length when sunrise and sunset are missing', () => {
    const third = mapFixture().days[2];

    expect(third?.photoperiod).toEqual({
      daylightSeconds: 34938.28,
      sunshineSeconds: 34253.82
    });
  });

  it('never exposes a provider identifier in the mapped forecast', () => {
    const keys = JSON.stringify(mapFixture()).match(/"[^"]+":/g) ?? [];

    expect(keys.filter((key) => PROVIDER_IDENTIFIER.test(key))).toEqual([]);
  });

  it('counts the humid hours of each forecast day from the hourly humidity', () => {
    expect(mapFixture().days.map(({ humidHours }) => humidHours)).toEqual([
      6,
      undefined,
      0
    ]);
  });

  it('gives no humid hours to a forecast day with a missing hour', () => {
    expect(mapFixture().days[1]).not.toHaveProperty('humidHours');
  });

  describe('recent past days', () => {
    it('keeps the temperatures, humid hours and precipitation of the requested past days', () => {
      const forecast = mapOpenMeteoForecast(
        openMeteoForecastFixtureWithPastDays(7),
        MADRID,
        7
      );

      expect(forecast.recentDays).toHaveLength(7);
      expect(forecast.recentDays[0]).toStrictEqual({
        date: '2026-11-14',
        min: 10,
        max: 13.7,
        mean: 11.6,
        humidHours: 6,
        precipitation: 2.6
      });
      expect(forecast.recentDays.at(-1)?.date).toBe('2026-11-20');
      expect(forecast.days.map(({ date }) => date)).toEqual([
        '2026-11-21',
        '2026-11-22',
        '2026-11-23'
      ]);
    });

    it('omits a past-day measurement the provider leaves out', () => {
      const payload = openMeteoForecastFixtureWithPastDays(1);
      const daily = payload.daily ?? {};
      const forecast = mapOpenMeteoForecast(
        {
          ...payload,
          daily: {
            ...daily,
            ...openMeteoDailyBlock({
              temperatureMean: [
                null,
                ...(daily.temperature_2m_mean ?? []).slice(1)
              ],
              precipitationSum: [
                null,
                ...(daily.precipitation_sum ?? []).slice(1)
              ]
            })
          },
          hourly: openMeteoHourlyBlock({ time: [], relativeHumidity: [] })
        },
        MADRID,
        1
      );

      expect(forecast.recentDays).toStrictEqual([
        { date: '2026-11-20', min: 10, max: 13.7 }
      ]);
    });

    it('no longer carries the leaf-wetness probability on recent days', () => {
      const forecast = mapOpenMeteoForecast(
        openMeteoForecastFixtureWithPastDays(2),
        MADRID,
        2
      );

      expect(JSON.stringify(forecast.recentDays)).not.toContain('leafWetness');
    });

    it('yields fewer recent days without failing when the payload is shorter', () => {
      const forecast = mapOpenMeteoForecast(
        openMeteoForecastFixture(),
        MADRID,
        7
      );

      expect(forecast.recentDays).toHaveLength(3);
      expect(forecast.days).toEqual([]);
    });

    it('keeps every entry as a forecast day when no past days are asked', () => {
      const forecast = mapOpenMeteoForecast(
        openMeteoForecastFixture(),
        MADRID,
        0
      );

      expect(forecast.recentDays).toEqual([]);
      expect(forecast.days).toEqual(mapFixture().days);
    });
  });
});
