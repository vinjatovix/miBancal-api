import type { CoordinatesPrimitives } from '../../../../../src/Contexts/shared/domain/spatial/index.js';
import {
  AGRONOMIC_WINDOW_DAYS,
  WEATHER_MEASUREMENT_SET,
  WeatherCell,
  type ArchiveHorizon,
  type WeatherCellPrimitives
} from '../../../../../src/Contexts/Weather/History/domain/index.js';
import { addCivilDays } from '../../../../../src/Contexts/Weather/shared/domain/index.js';

export type WeatherCellOverrides = {
  cell?: string;
  coordinates?: CoordinatesPrimitives;
  firstRequestedAt?: Date;
};

const DEFAULT_CELL = 'ezjmgt';
const DEFAULT_COORDINATES = { latitude: 40.4168, longitude: -3.7038 };
const DEFAULT_REQUESTED_AT = new Date('2026-11-01T10:00:00.000Z');

const base = (overrides: WeatherCellOverrides): WeatherCellPrimitives => {
  const requestedAt = overrides.firstRequestedAt ?? DEFAULT_REQUESTED_AT;
  return {
    cell: overrides.cell ?? DEFAULT_CELL,
    coordinates: overrides.coordinates ?? DEFAULT_COORDINATES,
    firstRequestedAt: requestedAt,
    lastRequestedAt: requestedAt
  };
};

const firstYearStart = (horizon: ArchiveHorizon): string =>
  addCivilDays(horizon.latestFinalized, -(AGRONOMIC_WINDOW_DAYS - 1));

const completeFirstYear = (
  horizon: ArchiveHorizon,
  overrides: WeatherCellOverrides
): WeatherCellPrimitives => ({
  ...base(overrides),
  coveredFrom: firstYearStart(horizon),
  coveredTo: horizon.latestFinalized,
  lastBackfillAt: DEFAULT_REQUESTED_AT,
  measurementSet: WEATHER_MEASUREMENT_SET
});

export const WeatherCellMother = {
  registered: (overrides: WeatherCellOverrides = {}): WeatherCell =>
    WeatherCell.fromPrimitives(base(overrides)),

  withPartialFirstYear: (
    horizon: ArchiveHorizon,
    days: number,
    overrides: WeatherCellOverrides = {}
  ): WeatherCell =>
    WeatherCell.fromPrimitives({
      ...completeFirstYear(horizon, overrides),
      coveredFrom: addCivilDays(horizon.latestFinalized, -(days - 1))
    }),

  withCompleteFirstYear: (
    horizon: ArchiveHorizon,
    overrides: WeatherCellOverrides = {}
  ): WeatherCell =>
    WeatherCell.fromPrimitives(completeFirstYear(horizon, overrides)),

  storedBeforeThisFeature: (
    overrides: WeatherCellOverrides = {}
  ): WeatherCell =>
    WeatherCell.fromPrimitives({
      ...base({ cell: 'ezdpye', ...overrides }),
      coveredFrom: '2025-11-17',
      coveredTo: '2026-11-16',
      lastBackfillAt: new Date('2026-11-21T06:00:00.000Z'),
      measurementSet: WEATHER_MEASUREMENT_SET
    }),

  withLegacyMeasurementSet: (
    horizon: ArchiveHorizon,
    overrides: WeatherCellOverrides = {}
  ): WeatherCell => {
    const { measurementSet: _current, ...legacy } = completeFirstYear(
      horizon,
      overrides
    );
    return WeatherCell.fromPrimitives(legacy);
  },

  midRecapture: (
    horizon: ArchiveHorizon,
    recapturedFrom: string,
    extendedFrom?: string
  ): WeatherCell =>
    WeatherCell.fromPrimitives({
      ...completeFirstYear(horizon, {}),
      measurementSet: 2,
      recapturedFrom,
      ...(extendedFrom !== undefined ? { extendedFrom } : {})
    }),

  withPreviousMeasurementSet: (
    horizon: ArchiveHorizon,
    extendedFrom: string
  ): WeatherCell =>
    WeatherCell.fromPrimitives({
      ...completeFirstYear(horizon, {}),
      measurementSet: 2,
      extendedFrom
    }),

  withLegacyRecaptureCursor: (
    horizon: ArchiveHorizon,
    recapturedTo: string
  ): WeatherCell => {
    const stored = {
      ...completeFirstYear(horizon, {}),
      measurementSet: 1,
      recapturedTo
    };
    return WeatherCell.fromPrimitives(stored);
  },

  midExtension: (
    horizon: ArchiveHorizon,
    extendedFrom: string,
    overrides: WeatherCellOverrides = {}
  ): WeatherCell =>
    WeatherCell.fromPrimitives({
      ...completeFirstYear(horizon, overrides),
      extendedFrom
    }),

  withFiveYearHistory: (
    horizon: ArchiveHorizon,
    overrides: WeatherCellOverrides = {}
  ): WeatherCell =>
    WeatherCell.fromPrimitives({
      ...completeFirstYear(horizon, overrides),
      extendedFrom: horizon.fiveYearStart
    })
};
