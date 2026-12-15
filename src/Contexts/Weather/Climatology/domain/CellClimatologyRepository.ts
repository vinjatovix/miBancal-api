import type { CellClimatology } from './CellClimatology.js';

export interface CellClimatologyRepository {
  save(climatology: CellClimatology): Promise<void>;
  findByCell(cell: string): Promise<CellClimatology | undefined>;
  findComputedAtByCell(): Promise<Map<string, Date>>;
}
