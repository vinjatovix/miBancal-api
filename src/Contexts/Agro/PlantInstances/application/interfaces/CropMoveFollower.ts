import type { CalendarDate } from '../../../../../shared/domain/value-objects/CalendarDate.js';

export type MovedCrop = {
  readonly id: string;
  readonly toSeedbed: boolean;
};

export type CropMove = {
  /** The owner of the crops, who may not be the person who moves them. */
  readonly ownerId: string;
  readonly crops: readonly MovedCrop[];
  readonly on: CalendarDate;
  readonly at: Date;
};

/** What has to be where its crops are, from the same instant that they move. */
export interface CropMoveFollower {
  /**
   * Runs inside the unit of work of the move, after the crops are written, and
   * once per attempt of it.
   */
  follow(move: CropMove): Promise<void>;
}
