import type { CultivationLogEntry } from '../../entities/CultivationLogEntry.js';

export interface CultivationLogEntryRepository {
  /** Inserts a new entry; an id already in use fails with a conflict. */
  create(entry: CultivationLogEntry): Promise<void>;
  /** Whether an entry of the owner was deleted. */
  deleteOwned(id: string, userId: string): Promise<boolean>;
  /** Every entry of the owner, by day and then by the order of recording. */
  findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]>;
}
