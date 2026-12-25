import type { ErasableRecordKind } from './ErasableRecordKind.js';

/**
 * What one batch deleted. `likedPlantIds` names the plant of every deleted
 * like, so their public counters can follow; it is empty for other kinds.
 */
export type ErasedBatch = {
  deleted: number;
  likedPlantIds: readonly string[];
};

/** Deletes the records an account holds, kind by kind, in bounded batches. */
export interface OwnedRecordsEraser {
  /**
   * Deletes at most `limit` records of `kind` held by `userId`. Joins the
   * active unit of work, if any.
   */
  eraseBatch(
    kind: ErasableRecordKind,
    userId: string,
    limit: number
  ): Promise<ErasedBatch>;

  /**
   * Removes the invitation of `userId` from at most `limit` of the emails that
   * others invited and answers how many it changed. The email and its dates
   * stay with its owner. Joins the active unit of work, if any.
   */
  detachInvitations(userId: string, limit: number): Promise<number>;

  /** Whether any kind still holds a record of `userId`, or an invitation names it. */
  holdsAny(userId: string): Promise<boolean>;
}
