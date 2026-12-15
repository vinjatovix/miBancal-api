import type { UserOwnedRecordKind } from './UserOwnedRecordKind.js';

/**
 * What one batch deleted. `likedPlantIds` names the plant of every deleted
 * like, so their public counters can follow; it is empty for other kinds.
 */
export type ErasedBatch = {
  deleted: number;
  likedPlantIds: readonly string[];
};

/** Deletes the records an account owns, kind by kind, in bounded batches. */
export interface OwnedRecordsEraser {
  /**
   * Deletes at most `limit` records of `kind` owned by `userId`. Joins the
   * active unit of work, if any.
   */
  eraseBatch(
    kind: UserOwnedRecordKind,
    userId: string,
    limit: number
  ): Promise<ErasedBatch>;

  /** Whether any kind still holds a record of `userId`. */
  holdsAny(userId: string): Promise<boolean>;
}
