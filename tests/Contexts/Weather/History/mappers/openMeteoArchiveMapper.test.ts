import { describe, expect, it } from '@jest/globals';

import { mapOpenMeteoArchive } from '../../../../../src/Contexts/Weather/History/mappers/openMeteoArchiveMapper.js';
import {
  openMeteoArchiveBaseFixture,
  openMeteoArchiveFixture
} from '../../__fixtures__/loadOpenMeteoFixture.js';

const mapFixture = () => mapOpenMeteoArchive(openMeteoArchiveFixture());

describe('mapOpenMeteoArchive', () => {
  it('maps the stored agronomic measurements of each day', () => {
    const [first] = mapFixture();

    expect(first).toStrictEqual({
      date: '2026-11-01',
      temperature: { min: 7.3, max: 20.4, mean: 13.6 },
      precipitationTotal: 0,
      humidHours: 6,
      timezone: 'Europe/Madrid',
      agronomy: {
        et0: 2.34,
        vpd: { max: 1.47 },
        soilTemperature: [
          { fromCm: 0, toCm: 7, mean: 15.243 },
          { fromCm: 7, toCm: 28, mean: 16.525 },
          { fromCm: 28, toCm: 100, mean: 18.842 },
          { fromCm: 100, toCm: 255, mean: 23.729 }
        ],
        soilMoisture: [
          { fromCm: 0, toCm: 7, mean: 0.081 },
          { fromCm: 7, toCm: 28, mean: 0.191 },
          { fromCm: 28, toCm: 100, mean: 0.234 },
          { fromCm: 100, toCm: 255, mean: 0.179 }
        ],
        photoperiod: {
          daylightSeconds: 37657.51,
          sunshineSeconds: 36000,
          sunrise: '2026-11-01T07:44',
          sunset: '2026-11-01T18:11'
        },
        relativeHumidity: { min: 39, max: 76, mean: 58 },
        precipitationHours: 0,
        wind: { speedMax: 9.8, gustsMax: 21.6 },
        solarRadiation: { shortwaveSum: 13.47 },
        weatherCode: 0
      }
    });
  });

  it('never produces values that the archive does not provide', () => {
    for (const day of mapFixture()) {
      expect(day.agronomy).not.toHaveProperty('precipitationProbability');
      expect(day.agronomy).not.toHaveProperty('leafWetness');
    }
  });

  it('omits soil moisture on a day without any valid hour', () => {
    const third = mapFixture()[2];

    expect(third?.agronomy).not.toHaveProperty('soilMoisture');
    expect(third?.agronomy?.soilTemperature).toHaveLength(4);
  });

  it('omits a daily value the archive leaves out instead of storing null', () => {
    const second = mapFixture()[1];

    expect(second?.agronomy).not.toHaveProperty('vpd');
    expect(JSON.stringify(mapFixture())).not.toContain('null');
  });

  it('counts the humid hours of each day from the hourly humidity', () => {
    expect(mapFixture().map(({ humidHours }) => humidHours)).toEqual([
      6,
      undefined,
      0
    ]);
  });

  it('gives no humid hours to a day with a missing hour', () => {
    expect(mapFixture()[1]).not.toHaveProperty('humidHours');
  });

  it('counts the humid hours of a base-only payload too', () => {
    expect(
      mapOpenMeteoArchive(openMeteoArchiveBaseFixture()).map(
        ({ humidHours }) => humidHours
      )
    ).toEqual([6, undefined, 0]);
  });

  it('maps a base-only payload to days with temperature, precipitation and timezone and no agronomy', () => {
    const days = mapOpenMeteoArchive(openMeteoArchiveBaseFixture());

    expect(days).toHaveLength(3);
    expect(days[1]).toStrictEqual({
      date: '2022-03-02',
      temperature: { min: 3.9, max: 15.8, mean: 9.6 },
      precipitationTotal: 3.4,
      timezone: 'Europe/Madrid'
    });
    for (const day of days) {
      expect(day).not.toHaveProperty('agronomy');
    }
  });
});
