import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { CultivationLogEntry } from '../../entities/CultivationLogEntry.js';
import type { CultivationLogPage } from '../../entities/CultivationLogPage.js';
import type { CultivationLogPageQuery } from '../../entities/types/index.js';

export interface CultivationLogEntryRepository {
  /** Inserts a new entry; an id already in use fails with a conflict. */
  create(entry: CultivationLogEntry): Promise<void>;
  /** Whether an entry of the owner was deleted. */
  deleteOwned(id: string, userId: string): Promise<boolean>;
  findOwnedById(
    id: string,
    userId: string
  ): Promise<Nullable<CultivationLogEntry>>;
  /** Entries of the owner by day, order of recording and id, in one direction. */
  findPageOwnedBy(
    userId: string,
    query: CultivationLogPageQuery
  ): Promise<CultivationLogPage>;
  /** Every entry of the owner, by day and then by the order of recording. */
  findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]>;
}
