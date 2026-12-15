import type { CoordinatesPrimitives } from '../../../../shared/domain/spatial/index.js';
import type { WeatherCellRepository } from '../../domain/index.js';

export type RegisterRequestedCellInput = {
  cell: string;
  coordinates: CoordinatesPrimitives;
};

export type RegisterRequestedCellDependencies = {
  weatherCellRepository: WeatherCellRepository;
};

export class RegisterRequestedCell {
  private readonly weatherCellRepository: WeatherCellRepository;

  constructor({ weatherCellRepository }: RegisterRequestedCellDependencies) {
    this.weatherCellRepository = weatherCellRepository;
  }

  async execute({
    cell,
    coordinates
  }: RegisterRequestedCellInput): Promise<void> {
    await this.weatherCellRepository.register({
      cell,
      coordinates,
      now: new Date()
    });
  }
}
