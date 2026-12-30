import type { CropSowingChange } from '../../domain/entities/types/CropSowing.js';

export type SowingReport = {
  /** The owner of the crops, who may not be the person who acts. */
  readonly ownerId: string;
  readonly actor: string;
  readonly at: Date;
  readonly crops: readonly CropSowingChange[];
};

/** The sowings of the log, which say the same as the crops at any instant. */
export interface SowingLog {
  /**
   * Runs inside the unit of work of the action, after the crops and their beds
   * are written, and once per attempt of it.
   */
  follow(report: SowingReport): Promise<void>;
}
