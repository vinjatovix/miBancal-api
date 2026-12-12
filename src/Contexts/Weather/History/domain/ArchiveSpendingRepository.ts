import type { ArchiveWork } from './ArchiveChunk.js';

export type ArchiveSpendingEntry = {
  at: Date;
  cost: number;
  cell: string;
  work: ArchiveWork;
};

export interface ArchiveSpendingRepository {
  record(entry: ArchiveSpendingEntry): Promise<void>;
  findSince(at: Date): Promise<ArchiveSpendingEntry[]>;
}
