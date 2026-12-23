import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { SeedLot } from '../../entities/SeedLot.js';
import type { SeedLotFilter } from '../../entities/types/SeedLotFilter.js';
import type { SeedLotPrimitives } from '../../entities/types/SeedLotPrimitives.js';

export interface SeedLotRepository {
  /** Insert-only: the id is made by the client; a used id answers 409. */
  create(seedLot: SeedLot): Promise<void>;
  /** Not scoped to an owner: only the access rule may call it, before anything is shown. */
  findActiveOfAnyOwnerById(id: string): Promise<Nullable<SeedLot>>;
  /** Active lots of the owner, newest first unless `sort` says otherwise. */
  listOwned(
    options: QueryOptions<SeedLotFilter>
  ): Promise<PaginatedResult<SeedLot>>;
  /** Every lot of the owner, deleted ones included, oldest first. */
  findAllOwnedBy(userId: string): Promise<SeedLot[]>;
  /**
   * Two complete states of the same lot from `toPrimitives`, before and after
   * the mutation; a field missing from `updated` is removed.
   */
  updateWithDiff(
    current: SeedLotPrimitives,
    updated: SeedLotPrimitives
  ): Promise<WriteOutcome>;
}
