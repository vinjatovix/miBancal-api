import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';

export type WeatherCellPrimitives = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  firstRequestedAt: Date;
  lastRequestedAt: Date;
  coveredFrom?: string;
  coveredTo?: string;
  lastBackfillAt?: Date;
};
