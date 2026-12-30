import type { PaginatedResult } from '../../../../../../shared/domain/query/interfaces/PaginatedResult.js';
import type { PaginationParams } from '../../../../../../shared/domain/query/interfaces/PaginationParams.js';
import type { Nullable } from '../../../../../../shared/domain/types/Nullable.js';
import type { CoordinatesPrimitives } from '../../../../../../shared/domain/value-objects/interfaces/index.js';
import type { WriteOutcome } from '../../../../../shared/domain/repositories/WriteOutcome.js';
import type { PlantInstance } from '../../entities/PlantInstance.js';
import type { PresenceEndReason } from '../../entities/types/CropEndReason.js';
import type { CropGrowthStatus } from '../../entities/types/CropGrowthStatus.js';
import type { PlantInstancePrimitives } from '../../entities/types/PlantInstancePrimitives.js';

/**
 * Beds of one owner that the access rule opened to someone else. An owner never
 * goes without their beds: the rest of their garden is not shared.
 */
export type SharedBeds = {
  ownerId: string;
  bedIds: readonly string[];
};

export type ListPlantInstancesParams = {
  userId: string;
  /** Adds the crops of these beds to the user's own ones, in the same page. */
  sharedBeds?: readonly SharedBeds[] | undefined;
  bedIds?: readonly string[] | undefined;
  plantIds?: readonly string[] | undefined;
  sort?:
    | {
        field: 'sownAt';
        order: 'asc' | 'desc';
      }
    | undefined;
  pagination: PaginationParams;
};

/** The id of a crop and the bed it grows in, without loading the crop. */
export type PlantInstanceRef = {
  id: string;
  bedId: string;
};

/**
 * What drawing a crop needs, plus the stored days (`YYYY-MM-DD`) the bed entry
 * rule reads. Optional fields are absent, never `null`.
 */
export type PlantInstanceOutline = {
  id: string;
  bedId: string;
  plantId: string;
  position?: CoordinatesPrimitives;
  growthStatus: CropGrowthStatus;
  version: number;
  sownAt: string;
  boughtSeedlingPlantedAt?: string;
  arrivedAt?: string;
  transplantedAt?: string;
  seedLotId?: string;
  holeId?: string;
};

/** Where to look for crops whose stays in some beds have ended. */
export type EndedStaySourceParams = {
  userId: string;
  /** Already reduced to active beds of `userId`; empty only with `sharedBeds`. */
  bedIds: readonly string[];
  /** Adds the crops of these beds to the ones of `bedIds`. */
  sharedBeds?: readonly SharedBeds[] | undefined;
  /** Presence-only ends to keep; every other presence-only end is left out. */
  includedPresenceEndReasons: readonly PresenceEndReason[];
  /** Only crops sown on or before this day (`YYYY-MM-DD`). */
  enteredNotAfter?: string | undefined;
};

export interface PlantInstanceRepository {
  /** Inserts a new crop; an id already in use fails with a conflict. */
  save(instance: PlantInstance): Promise<void>;
  /** Inserts multiple crops atomically; an id already in use fails with a conflict. */
  saveMany(instances: PlantInstance[]): Promise<void>;
  updateWithDiff(
    current: PlantInstancePrimitives,
    updated: PlantInstancePrimitives
  ): Promise<WriteOutcome>;
  /**
   * Takes back the confirmed sowing of the active crops among `ids`. Each one
   * that changes gets a new version; the removed ones keep theirs.
   */
  takeBackSowings(
    ids: readonly string[],
    userId: string,
    change: { by: string; at: Date }
  ): Promise<void>;
  /** Not scoped to an owner: only the access rule may call it, before anything is shown. */
  findActiveOfAnyOwnerById(id: string): Promise<Nullable<PlantInstance>>;
  /** Not scoped to an owner, like `findActiveOfAnyOwnerById`; missing or deleted crops are left out. */
  findActiveOfAnyOwnerByIds(ids: readonly string[]): Promise<PlantInstance[]>;
  /** Not scoped to an owner, like `findActiveOfAnyOwnerById`; the crop can be in any status, removed ones included. */
  findOfAnyOwnerById(id: string): Promise<Nullable<PlantInstance>>;
  /** Not scoped to an owner: only the access rule may call it. The crops can be in any status, removed ones included. */
  findOfAnyOwnerByIds(ids: readonly string[]): Promise<PlantInstance[]>;
  /** The crops of the owner in any status, removed ones included, in no particular order. */
  findOwnedByIds(
    ids: readonly string[],
    userId: string
  ): Promise<PlantInstance[]>;
  /** A crop of the owner in any status, removed ones included. */
  findOwnedById(id: string, userId: string): Promise<Nullable<PlantInstance>>;
  /** Every crop of the owner, removed ones included, in no particular order. */
  findAllOwnedBy(userId: string): Promise<PlantInstance[]>;
  listOwnedActive(
    params: ListPlantInstancesParams
  ): Promise<PaginatedResult<PlantInstance>>;
  /** Active crops of the beds, earliest sown first, crop id breaking ties. */
  findActiveByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstance[]>;
  /** Same order as `findActiveByBedIds`, reading only ids. */
  findActiveRefsByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceRef[]>;
  /** Same filter and order as `findActiveByBedIds`, reading only what drawing needs. */
  findActiveOutlinesByBedIds(
    bedIds: string[],
    userId: string
  ): Promise<PlantInstanceOutline[]>;
  findActiveByBedId(bedId: string, userId: string): Promise<PlantInstance[]>;
  /** Whether a crop of the bed was removed as thinned at or after `since`. */
  hasCropRemovedAsThinnedSince(
    bedId: string,
    userId: string,
    since: Date
  ): Promise<boolean>;
  /** The user's crops removed from the beds or transplanted out of them. */
  findEndedStaySources(params: EndedStaySourceParams): Promise<PlantInstance[]>;
  /**
   * The crops that the deletion of the bed ends. One removed with a reason of
   * its own is left out: it was announced on its own.
   */
  findIdsRetiredWithBed(
    bedId: string,
    userId: string,
    deletedAt: Date
  ): Promise<string[]>;
  markAllInBedAsRemoved(
    bedId: string,
    userId: string,
    removedAt: Date,
    updatedBy: string
  ): Promise<number>;
}
