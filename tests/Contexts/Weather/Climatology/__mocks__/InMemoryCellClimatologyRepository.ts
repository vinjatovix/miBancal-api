import type {
  CellClimatology,
  CellClimatologyRepository
} from '../../../../../src/Contexts/Weather/Climatology/domain/index.js';

export class InMemoryCellClimatologyRepository implements CellClimatologyRepository {
  private readonly tables = new Map<string, CellClimatology>();
  readonly saved: CellClimatology[] = [];

  constructor(tables: ReadonlyArray<CellClimatology> = []) {
    for (const table of tables) {
      this.tables.set(table.cell, table);
    }
  }

  save(climatology: CellClimatology): Promise<void> {
    this.tables.set(climatology.cell, climatology);
    this.saved.push(climatology);
    return Promise.resolve();
  }

  findByCell(cell: string): Promise<CellClimatology | undefined> {
    return Promise.resolve(this.tables.get(cell));
  }

  findComputedAtByCell(): Promise<Map<string, Date>> {
    return Promise.resolve(
      new Map(
        [...this.tables.values()].map((table) => [table.cell, table.computedAt])
      )
    );
  }

  stored(cell: string): CellClimatology | undefined {
    return this.tables.get(cell);
  }
}
