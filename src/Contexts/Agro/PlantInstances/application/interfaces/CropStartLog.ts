import type { CropStartChange } from '../../domain/entities/types/CropStart.js';

export type CropStartReport = {
  /** The owner of the crops, who may not be the person who acts. */
  readonly ownerId: string;
  readonly actor: string;
  readonly at: Date;
  readonly crops: readonly CropStartChange[];
};

/** The starts of the log, which say the same as the crops at any instant. */
export interface CropStartLog {
  /**
   * Runs inside the unit of work of the action, after the crops and their beds
   * are written, and once per attempt of it.
   */
  follow(report: CropStartReport): Promise<void>;
}
