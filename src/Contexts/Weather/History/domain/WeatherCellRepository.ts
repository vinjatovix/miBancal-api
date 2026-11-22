import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
import type { WeatherCellPrimitives } from './WeatherCell.js';

export type RegisterCellInput = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  now: Date;
};

export type MarkBackfilledInput = {
  cell: string;
  coveredFrom: string;
  coveredTo: string;
  measurementSet: number;
  now: Date;
};

export interface WeatherCellRepository {
  register(input: RegisterCellInput): Promise<void>;
  findAll(): Promise<WeatherCellPrimitives[]>;
  markBackfilled(input: MarkBackfilledInput): Promise<void>;
}
