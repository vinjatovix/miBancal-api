import type {
  AgronomicMeasurements,
  SoilDepth,
  SoilLayer,
  StoredAgronomicMeasurements
} from '../../../../../src/Contexts/Weather/shared/domain/index.js';

const HISTORY_SOIL_DEPTHS: ReadonlyArray<SoilDepth> = [
  { fromCm: 0, toCm: 7 },
  { fromCm: 7, toCm: 28 },
  { fromCm: 28, toCm: 100 },
  { fromCm: 100, toCm: 255 }
];

const FORECAST_SOIL_TEMPERATURE_DEPTHS: ReadonlyArray<SoilDepth> = [
  { fromCm: 0, toCm: 0 },
  { fromCm: 6, toCm: 6 },
  { fromCm: 18, toCm: 18 },
  { fromCm: 54, toCm: 54 }
];

const FORECAST_SOIL_MOISTURE_DEPTHS: ReadonlyArray<SoilDepth> = [
  { fromCm: 0, toCm: 1 },
  { fromCm: 1, toCm: 3 },
  { fromCm: 3, toCm: 9 },
  { fromCm: 9, toCm: 27 },
  { fromCm: 27, toCm: 81 }
];

const layersAt = (
  depths: ReadonlyArray<SoilDepth>,
  firstMean: number,
  step: number
): SoilLayer[] =>
  depths.map((depth, index) => ({ ...depth, mean: firstMean + index * step }));

export class AgronomicMeasurementsMother {
  static full(
    overrides: Partial<AgronomicMeasurements> = {}
  ): AgronomicMeasurements {
    return {
      et0: 2.34,
      vpd: { max: 1.47 },
      soilTemperature: layersAt(HISTORY_SOIL_DEPTHS, 14.5, 2),
      soilMoisture: layersAt(HISTORY_SOIL_DEPTHS, 0.07, 0.05),
      photoperiod: {
        daylightSeconds: 37657.51,
        sunshineSeconds: 36000,
        sunrise: '2026-11-01T07:44',
        sunset: '2026-11-01T18:11'
      },
      gdd: 13.85,
      relativeHumidity: { min: 39, max: 76, mean: 58 },
      precipitationProbability: { min: 0, max: 40, mean: 3 },
      precipitationHours: 2,
      wind: { speedMax: 9.8, gustsMax: 21.6 },
      solarRadiation: { shortwaveSum: 13.47 },
      weatherCode: 3,
      leafWetness: { probabilityMean: 27 },
      ...overrides
    };
  }

  static stored(
    overrides: Partial<StoredAgronomicMeasurements> = {}
  ): StoredAgronomicMeasurements {
    const {
      gdd: _gdd,
      precipitationProbability: _probability,
      leafWetness: _leafWetness,
      ...stored
    } = AgronomicMeasurementsMother.full();
    return { ...stored, ...overrides };
  }

  static forecastStyle(
    overrides: Partial<AgronomicMeasurements> = {}
  ): AgronomicMeasurements {
    return AgronomicMeasurementsMother.full({
      soilTemperature: layersAt(FORECAST_SOIL_TEMPERATURE_DEPTHS, 10.4, 1.5),
      soilMoisture: layersAt(FORECAST_SOIL_MOISTURE_DEPTHS, 0.257, 0.001),
      ...overrides
    });
  }

  static empty(): AgronomicMeasurements {
    return {};
  }
}
