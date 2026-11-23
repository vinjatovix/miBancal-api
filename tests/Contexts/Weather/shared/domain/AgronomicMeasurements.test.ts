import { describe, expect, it } from '@jest/globals';

import {
  cleanAgronomicMeasurements,
  toStoredAgronomicMeasurements
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';
import { AgronomicMeasurementsMother } from './AgronomicMeasurementsMother.js';

describe('cleanAgronomicMeasurements', () => {
  it('keeps a complete set of measurements unchanged', () => {
    const measurements = AgronomicMeasurementsMother.full();

    expect(cleanAgronomicMeasurements(measurements)).toStrictEqual(
      measurements
    );
  });

  it('drops non-finite and missing numbers', () => {
    const cleaned = cleanAgronomicMeasurements({
      et0: Number.NaN,
      precipitationHours: Number.POSITIVE_INFINITY,
      vpd: { max: null },
      weatherCode: 3
    });

    expect(cleaned).toStrictEqual({ weatherCode: 3 });
  });

  it.each([
    ['a weather code that is not a whole number', { weatherCode: 2.5 }],
    ['a weather code beyond the WMO range', { weatherCode: 100 }],
    ['a negative weather code', { weatherCode: -1 }],
    ['a negative evapotranspiration', { et0: -0.1 }],
    ['a negative vapour pressure deficit', { vpd: { max: -0.2 } }],
    ['a negative wind speed', { wind: { speedMax: -3 } }],
    ['a negative radiation sum', { solarRadiation: { shortwaveSum: -1 } }],
    ['a leaf wetness above 100 %', { leafWetness: { probabilityMean: 101 } }],
    ['a sunrise without a local date', { photoperiod: { sunrise: '08:07' } }]
  ])('drops %s', (_label, raw) => {
    expect(cleanAgronomicMeasurements(raw)).toBeUndefined();
  });

  it.each([
    ['photoperiod', { photoperiod: { sunrise: null, sunset: undefined } }],
    ['relativeHumidity', { relativeHumidity: { min: null, max: Number.NaN } }],
    ['precipitationProbability', { precipitationProbability: {} }],
    ['wind', { wind: { speedMax: null, gustsMax: null } }],
    ['vpd', { vpd: { max: null } }]
  ])(
    'drops a nested %s object whose sub-fields are all missing',
    (_label, raw) => {
      expect(cleanAgronomicMeasurements(raw)).toBeUndefined();
    }
  );

  it('keeps only the sub-fields that hold a value', () => {
    const cleaned = cleanAgronomicMeasurements({
      photoperiod: { daylightSeconds: 86400, sunrise: null, sunset: null },
      wind: { speedMax: 12, gustsMax: null }
    });

    expect(cleaned).toStrictEqual({
      photoperiod: { daylightSeconds: 86400 },
      wind: { speedMax: 12 }
    });
  });

  it('drops an empty soil array and layers without a finite mean', () => {
    const cleaned = cleanAgronomicMeasurements({
      soilTemperature: [],
      soilMoisture: [
        { fromCm: 0, toCm: 7, mean: null },
        { fromCm: 7, toCm: 28, mean: 0.2 },
        { fromCm: 28, toCm: 100, mean: Number.NaN }
      ]
    });

    expect(cleaned).toStrictEqual({
      soilMoisture: [{ fromCm: 7, toCm: 28, mean: 0.2 }]
    });
  });

  it('drops a layer whose depth range is not valid', () => {
    const cleaned = cleanAgronomicMeasurements({
      soilTemperature: [
        { fromCm: 10, toCm: 5, mean: 12 },
        { fromCm: -1, toCm: 5, mean: 12 },
        { fromCm: 1.5, toCm: 5, mean: 12 }
      ]
    });

    expect(cleaned).toBeUndefined();
  });

  it('orders soil layers from the surface downwards', () => {
    const cleaned = cleanAgronomicMeasurements({
      soilTemperature: [
        { fromCm: 54, toCm: 54, mean: 15 },
        { fromCm: 0, toCm: 0, mean: 10 },
        { fromCm: 18, toCm: 18, mean: 13 }
      ]
    });

    expect(
      cleaned?.soilTemperature?.map((layer) => layer.fromCm)
    ).toStrictEqual([0, 18, 54]);
  });

  it('returns undefined when nothing remains', () => {
    expect(
      cleanAgronomicMeasurements(AgronomicMeasurementsMother.empty())
    ).toBeUndefined();
    expect(cleanAgronomicMeasurements(undefined)).toBeUndefined();
  });
});

describe('toStoredAgronomicMeasurements', () => {
  it('never keeps the values that history derives or does not apply', () => {
    const stored = toStoredAgronomicMeasurements(
      AgronomicMeasurementsMother.full()
    );

    expect(stored).toStrictEqual(AgronomicMeasurementsMother.stored());
  });

  it('returns undefined when only unstored values are present', () => {
    expect(
      toStoredAgronomicMeasurements({
        precipitationProbability: { min: 0, max: 40, mean: 3 },
        leafWetness: { probabilityMean: 5 }
      })
    ).toBeUndefined();
  });
});
