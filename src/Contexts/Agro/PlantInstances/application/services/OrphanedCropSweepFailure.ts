export type OrphanedBedFailure = {
  readonly bedId: string;
  readonly error: unknown;
};

export class OrphanedCropSweepFailure extends Error {
  public readonly failures: readonly OrphanedBedFailure[];

  constructor(failures: readonly OrphanedBedFailure[]) {
    super(
      `Reconciliation sweep could not retire the crops of ${failures.length} bed(s): ${failures
        .map((f) => f.bedId)
        .join(', ')}`
    );
    this.name = 'OrphanedCropSweepFailure';
    this.failures = failures;
    Error.captureStackTrace?.(this, new.target);
  }
}
