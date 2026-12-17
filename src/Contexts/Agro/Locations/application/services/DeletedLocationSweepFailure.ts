export type LocationSweepFailureItem = {
  readonly locationId: string;
  readonly error: unknown;
};

export class DeletedLocationSweepFailure extends Error {
  public readonly failures: readonly LocationSweepFailureItem[];

  constructor(failures: readonly LocationSweepFailureItem[]) {
    super(
      `Reconciliation sweep could not delete contents of ${failures.length} location(s): ${failures
        .map((f) => f.locationId)
        .join(', ')}`
    );
    this.name = 'DeletedLocationSweepFailure';
    this.failures = failures;
    Error.captureStackTrace?.(this, new.target);
  }
}
