import {
  Coordinates,
  GeographicCell
} from '../../../../shared/domain/spatial/index.js';
import type {
  CellClimatology,
  CellClimatologyRepository
} from '../../domain/index.js';

export type GetCellClimatologyInput =
  { cell: string } | { latitude: number; longitude: number };

export type GetCellClimatologyDependencies = {
  cellClimatologyRepository: CellClimatologyRepository;
  weatherGeohashPrecision: number;
};

export class GetCellClimatology {
  private readonly cellClimatologyRepository: CellClimatologyRepository;
  private readonly precision: number;

  constructor({
    cellClimatologyRepository,
    weatherGeohashPrecision
  }: GetCellClimatologyDependencies) {
    this.cellClimatologyRepository = cellClimatologyRepository;
    this.precision = weatherGeohashPrecision;
  }

  async execute(
    input: GetCellClimatologyInput
  ): Promise<CellClimatology | undefined> {
    return this.cellClimatologyRepository.findByCell(this.cellOf(input));
  }

  private cellOf(input: GetCellClimatologyInput): string {
    if ('cell' in input) {
      return input.cell;
    }
    return GeographicCell.fromCoordinates(
      Coordinates.fromPrimitives(input),
      this.precision
    ).value;
  }
}
