import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';

const LEGACY_WEATHER_MEASUREMENT_SET = 1;
export const WEATHER_MEASUREMENT_SET = 2;

export type WeatherCellPrimitives = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  firstRequestedAt: Date;
  lastRequestedAt: Date;
  coveredFrom?: string;
  coveredTo?: string;
  lastBackfillAt?: Date;
  measurementSet?: number;
};

export const capturedMeasurementSet = (cell: WeatherCellPrimitives): number =>
  cell.measurementSet ?? LEGACY_WEATHER_MEASUREMENT_SET;

export const needsFullRecapture = (cell: WeatherCellPrimitives): boolean =>
  cell.coveredTo !== undefined &&
  capturedMeasurementSet(cell) < WEATHER_MEASUREMENT_SET;
