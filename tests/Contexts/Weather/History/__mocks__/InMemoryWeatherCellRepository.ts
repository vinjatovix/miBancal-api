import {
  WeatherCell,
  type RegisterCellInput,
  type WeatherCellPrimitives,
  type WeatherCellRepository
} from '../../../../../src/Contexts/Weather/History/domain/index.js';

export class InMemoryWeatherCellRepository implements WeatherCellRepository {
  private readonly cells = new Map<string, WeatherCellPrimitives>();
  readonly savedCoverage: WeatherCellPrimitives[] = [];

  constructor(cells: ReadonlyArray<WeatherCell> = []) {
    for (const cell of cells) {
      this.cells.set(cell.cell, cell.toPrimitives());
    }
  }

  register({ cell, coordinates, now }: RegisterCellInput): Promise<void> {
    const existing = this.cells.get(cell);
    this.cells.set(
      cell,
      existing === undefined
        ? { cell, coordinates, firstRequestedAt: now, lastRequestedAt: now }
        : { ...existing, lastRequestedAt: now }
    );
    return Promise.resolve();
  }

  findAll(): Promise<WeatherCell[]> {
    return Promise.resolve(
      [...this.cells.values()].map((primitives) =>
        WeatherCell.fromPrimitives(primitives)
      )
    );
  }

  saveCoverage(cell: WeatherCell): Promise<void> {
    const primitives = cell.toPrimitives();
    this.cells.set(cell.cell, primitives);
    this.savedCoverage.push(primitives);
    return Promise.resolve();
  }

  stored(cell: string): WeatherCell | undefined {
    const primitives = this.cells.get(cell);
    return primitives === undefined
      ? undefined
      : WeatherCell.fromPrimitives(primitives);
  }

  storedCells(): WeatherCell[] {
    return [...this.cells.values()].map((primitives) =>
      WeatherCell.fromPrimitives(primitives)
    );
  }
}
