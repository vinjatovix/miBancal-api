import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { Location } from '../../entities/Location.js';
import type { LocationFilter } from '../../entities/types/LocationFilter.js';
import type { LocationPrimitives } from '../../entities/types/LocationPrimitives.js';

export interface LocationRepository {
  /** Insert-only: the id is client-suppliable, like Bed. */
  create(location: Location): Promise<void>;
  findOwnedActiveById(id: string, userId: string): Promise<Nullable<Location>>;
  /** Not scoped to an owner: only the access rule may call it, before anything is shown. */
  findActiveOfAnyOwnerById(id: string): Promise<Nullable<Location>>;
  /** Not scoped to an owner, like `findActiveOfAnyOwnerById`; missing or deleted locations are left out. */
  findActiveOfAnyOwnerByIds(ids: readonly string[]): Promise<Location[]>;
  conditionalIncrementVersion(
    id: string,
    expectedVersion: number
  ): Promise<void>;
  /**
   * Makes the units of work that change who edits a location wait for each
   * other: the second one is retried. MUST run inside `UnitOfWork.run`. It does
   * not change the version. Answers whether the owner has that active location.
   */
  reserveSharingGuard(id: string, ownerId: string): Promise<boolean>;
  /** Batch resolution for multiple location IDs owned by the user. */
  findActiveByIdsForOwner(ids: string[], userId: string): Promise<Location[]>;
  /** Locations of the owner among `ids`, deleted ones included; missing or foreign ones are left out. */
  findOwnedByIds(ids: string[], userId: string): Promise<Location[]>;
  /** Case/accent-insensitive equality under the `es`/strength-1 collation. */
  findActiveByNameForOwner(
    userId: string,
    name: string
  ): Promise<Nullable<Location>>;
  /** Every location of the owner, deleted ones included, in no particular order. */
  findAllOwnedBy(userId: string): Promise<Location[]>;
  findAll(
    options?: QueryOptions<LocationFilter>
  ): Promise<PaginatedResult<Location>>;
  /** Active locations of the owner together with the active ones among `sharedIds`. */
  listOwnedOrShared(
    userId: string,
    sharedIds: readonly string[],
    options?: Omit<QueryOptions<LocationFilter>, 'filter'>
  ): Promise<PaginatedResult<Location>>;
  /** The same locations as `listOwnedOrShared`, all of them, by name and then by id. */
  findAllOwnedOrShared(
    userId: string,
    sharedIds: readonly string[]
  ): Promise<Location[]>;
  /**
   * Receives two complete states of the same aggregate, both produced by the
   * same domain mapper (`toPrimitives` before and after the mutation
   * method). A field missing from `updated` is removed (`$unset`). Returns
   * `written` (version advanced by one) or `unchanged` (confirmed no-op).
   */
  updateWithDiff(
    current: LocationPrimitives,
    updated: LocationPrimitives
  ): Promise<WriteOutcome>;
}
