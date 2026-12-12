import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { Reminder } from '../../entities/Reminder.js';
import type { ReminderFilter } from '../../entities/types/ReminderFilter.js';
import type { ReminderPrimitives } from '../../entities/types/ReminderPrimitives.js';

export interface ReminderRepository {
  create(reminder: Reminder): Promise<void>;
  findOwnedById(id: string, userId: string): Promise<Nullable<Reminder>>;
  listOwned(
    options: QueryOptions<ReminderFilter>
  ): Promise<PaginatedResult<Reminder>>;
  /** Every reminder of the owner, whatever its status, in no particular order. */
  findAllOwnedBy(userId: string): Promise<Reminder[]>;
  findPendingForBed(userId: string, bedId: string): Promise<Reminder[]>;
  findPendingForCrops(
    userId: string,
    plantInstanceIds: string[]
  ): Promise<Reminder[]>;
  updateWithDiff(
    current: ReminderPrimitives,
    updated: ReminderPrimitives
  ): Promise<WriteOutcome>;
  delete(id: string, expectedVersion: number): Promise<boolean>;
}
