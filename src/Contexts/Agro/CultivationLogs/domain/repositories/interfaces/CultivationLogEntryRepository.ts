import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { CalendarDate } from '../../../../../../shared/domain/value-objects/CalendarDate.js';
import type { GardenReach } from '../../../../LocationSharing/domain/GardenReach.js';
import type { GardenAuthor } from '../../../../shared/domain/GardenAuthor.js';
import type { CultivationLogEntry } from '../../entities/CultivationLogEntry.js';
import type { CultivationLogPage } from '../../entities/CultivationLogPage.js';
import type {
  CultivationLogPageQuery,
  CultivationLogType
} from '../../entities/types/index.js';

export type CropStartsQuery = {
  readonly userId: string;
  readonly bedIds: readonly string[];
  readonly days: readonly string[];
};

export type CropStartWrites = {
  readonly created: readonly CultivationLogEntry[];
  /** Each one with the version after the change. */
  readonly changed: readonly CultivationLogEntry[];
  readonly deleted: readonly CultivationLogEntry[];
};

export interface CultivationLogEntryRepository {
  /** Inserts a new entry; an id already in use fails with a conflict. */
  create(entry: CultivationLogEntry): Promise<void>;
  /** Inserts all the new entries, or none when there are none. */
  createMany(entries: readonly CultivationLogEntry[]): Promise<void>;
  /** Whether an entry of the owner was deleted. */
  deleteOwned(id: string, userId: string): Promise<boolean>;
  findOwnedById(
    id: string,
    userId: string
  ): Promise<Nullable<CultivationLogEntry>>;
  /** Whoever calls it checks the access before showing or changing anything. */
  findOfAnyOwnerById(id: string): Promise<Nullable<CultivationLogEntry>>;
  /**
   * Entries that can be seen from the reach by day, order of recording and id,
   * in one direction. The departure of a crop goes under the bed it left.
   */
  findPageSeenFrom(
    reach: GardenReach,
    query: CultivationLogPageQuery
  ): Promise<CultivationLogPage>;
  /** Every entry of the owner, by day and then by the order of recording. */
  findAllOwnedBy(userId: string): Promise<CultivationLogEntry[]>;
  /** What the person recorded in the gardens of others, in no particular order. */
  findAllRecordedForOthersBy(
    author: GardenAuthor
  ): Promise<CultivationLogEntry[]>;
  /** Entries of the owner of that type about a later day, in no particular order. */
  findLaterThan(
    userId: string,
    type: CultivationLogType,
    day: CalendarDate
  ): Promise<CultivationLogEntry[]>;
  /** The starts of crops of the owner in any of the beds on any of the days. */
  findCropStarts(query: CropStartsQuery): Promise<CultivationLogEntry[]>;
  /**
   * Fails with `concurrentModification` when an entry to change or to delete is
   * no longer the one that was read.
   */
  writeCropStarts(writes: CropStartWrites): Promise<void>;
}
