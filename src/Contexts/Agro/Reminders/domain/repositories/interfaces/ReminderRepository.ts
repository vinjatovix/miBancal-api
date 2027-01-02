import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { BedReach } from '../../../../LocationSharing/domain/GardenReach.js';
import type { GardenAuthor } from '../../../../shared/domain/GardenAuthor.js';
import type { Reminder } from '../../entities/Reminder.js';
import type { ReminderFilter } from '../../entities/types/ReminderFilter.js';
import type { ReminderPrimitives } from '../../entities/types/ReminderPrimitives.js';
import type { LoggedEntryKey } from '../../LoggedAction.js';

export type ReminderListOptions = Partial<QueryOptions<ReminderFilter>>;

export interface ReminderRepository {
  create(reminder: Reminder): Promise<void>;
  /**
   * A reminder of any owner. Nothing about it can be shown or changed before
   * the access rule accepts the reader.
   */
  findOfAnyOwnerById(id: string): Promise<Nullable<Reminder>>;
  /** The filter narrows the reach and never widens it. */
  listWithin(
    reach: BedReach,
    options: ReminderListOptions
  ): Promise<PaginatedResult<Reminder>>;
  /** Every reminder of the owner, whatever its status, in no particular order. */
  findAllOwnedBy(userId: string): Promise<Reminder[]>;
  /**
   * What the person planned in the gardens of others, in no particular order.
   * The system signs with a text that an account could hold, so its reminders
   * are left out by their origin.
   */
  findAllPlannedForOthersBy(author: GardenAuthor): Promise<Reminder[]>;
  findPendingForBed(userId: string, bedId: string): Promise<Reminder[]>;
  /**
   * Pending reminders of the owner scoped to crops that belong to this bed.
   */
  findPendingWithCropsForBed(
    userId: string,
    bedId: string
  ): Promise<Reminder[]>;
  findPendingForCrops(
    userId: string,
    plantInstanceIds: string[]
  ): Promise<Reminder[]>;
  /** Pending reminders of the owner that follow one of these. */
  findPendingFollowUpsOf(
    userId: string,
    reminderIds: readonly string[]
  ): Promise<Reminder[]>;
  /** Those of the owner that are still closed by this entry. */
  findClosedByEntry(userId: string, entry: LoggedEntryKey): Promise<Reminder[]>;
  updateWithDiff(
    current: ReminderPrimitives,
    updated: ReminderPrimitives
  ): Promise<WriteOutcome>;
  delete(id: string, expectedVersion: number): Promise<boolean>;
}
