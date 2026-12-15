import type { CoordinatesPrimitives } from '../../../shared/domain/spatial/index.js';
import type { WeatherCell } from './WeatherCell.js';

export type RegisterCellInput = {
  cell: string;
  coordinates: CoordinatesPrimitives;
  now: Date;
};

export interface WeatherCellRepository {
  register(input: RegisterCellInput): Promise<void>;
  findAll(): Promise<WeatherCell[]>;
  saveCoverage(cell: WeatherCell): Promise<void>;
}
