import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { QueryOptions } from '../../../../../../shared/domain/query/interfaces/QueryOptions.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { Bed } from '../../entities/Bed.js';
import type { BedFilter } from '../../entities/types/BedFilter.js';
import type { BedPrimitives } from '../../entities/types/BedPrimitives.js';

/** Locations of one owner that the access rule opened to someone else. */
export type SharedLocations = {
  ownerId: string;
  locationIds: readonly string[];
};

/** The id of a bed and its owner, without loading the bed. */
export type BedRef = {
  id: string;
  ownerId: string;
};

export interface BedRepository {
  /** A bed of any owner, deleted ones included. */
  findById(id: string): Promise<Nullable<Bed>>;
  findOwnedActiveById(id: string, userId: string): Promise<Nullable<Bed>>;
  /** Not scoped to an owner: only the access rule may call it, before anything is shown. */
  findActiveOfAnyOwnerById(id: string): Promise<Nullable<Bed>>;
  /** Not scoped to an owner, like `findActiveOfAnyOwnerById`; missing or deleted beds are left out. */
  findActiveOfAnyOwnerByIds(ids: readonly string[]): Promise<Bed[]>;
  /** Not scoped to an owner, like `findActiveOfAnyOwnerById`; deleted beds are included and missing ones left out. */
  findOfAnyOwnerByIds(ids: readonly string[]): Promise<Bed[]>;
  /** The active beds that each owner has in their own `locationIds`; only the access rule may call it. */
  findActiveRefsBySharedLocations(
    shared: readonly SharedLocations[]
  ): Promise<BedRef[]>;
  /** Active beds of the location owned by `userId`; deleted beds, beds of other locations or foreign ones are left out. */
  findActiveByLocation(locationId: string, userId: string): Promise<Bed[]>;
  /** Active beds of the owner among `ids`; missing, deleted or foreign ones are left out. */
  findOwnedActiveByIds(ids: string[], userId: string): Promise<Bed[]>;
  /** Beds of the owner among `ids`, deleted ones included; missing or foreign ones are left out. */
  findOwnedByIds(ids: string[], userId: string): Promise<Bed[]>;
  conditionalIncrementVersion(
    id: string,
    expectedVersion: number
  ): Promise<void>;
  save(bed: Bed): Promise<void>;
  /**
   * Receives two complete states of the same aggregate, both produced by the
   * same domain mapper (`toPrimitives` before and after the mutation method).
   * MUST NOT receive a partial object or patch: a field missing from `updated`
   * is removed (`$unset`). Never adds audit metadata; only `version` is
   * advanced by storage. An empty diff writes nothing but is confirmed with
   * the same active + version check as a write.
   *
   * Returns `written` (version advanced by one) or `unchanged` (confirmed
   * no-op), never a version number.
   */
  updateWithDiff(
    current: BedPrimitives,
    updated: BedPrimitives
  ): Promise<WriteOutcome>;
  findAll(options?: QueryOptions<BedFilter>): Promise<PaginatedResult<Bed>>;
  exists(id: string): Promise<boolean>;
  findByUserId(userId: string, filter?: BedFilter): Promise<Bed[]>;
  /** Every bed of the owner, deleted ones included, in no particular order. */
  findAllOwnedBy(userId: string): Promise<Bed[]>;
  /**
   * Writes each bed's placement and environment against the version it was read
   * at; one that changed meanwhile throws `concurrentModification`. The
   * environment is set when present and never removed.
   */
  updateCanvasStates(beds: readonly Bed[]): Promise<void>;
  /**
   * Adds 1 to a counter of each bed of the owner, deleted ones included, so
   * that two units of work over the sowings of one bed cannot both commit. The
   * version of the bed does not change.
   */
  raiseSowingsRevision(ids: readonly string[], userId: string): Promise<void>;
  /** Inserts multiple beds using the unit of work session; a duplicate key throws a domain conflict like save. */
  saveMany(beds: Bed[]): Promise<void>;
  /** Returns the subset of `ids` that already exist in storage, belonging to any user and deleted ones included. */
  findExistingIds(ids: string[]): Promise<string[]>;
  /**
   * Confirms within `unitOfWork.run` that the bed remains active at `version` without advancing it.
   * Throws `DomainConflictException` with `conflictType: 'concurrentModification'` and `bedId` if not.
   */
  confirmVersion(id: string, version: number): Promise<void>;
}
