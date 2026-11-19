export type OrphanedCropBed = {
  readonly id: string;
  readonly ownerId: string;
  readonly deletedBy: string;
  readonly deletedAt: Date;
};

export interface OrphanedCropReader {
  /**
   * Beds soft-deleted strictly before `deletedBefore`, with at least one ACTIVE crop
   * belonging to the bed's owner, sorted oldest deletion first.
   * `deletedBy` is the bed's last audited updater.
   */
  findBedsWithOrphanedCrops(
    deletedBefore: Date
  ): Promise<readonly OrphanedCropBed[]>;
}
