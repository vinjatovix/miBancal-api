/**
 * How a seed sown from a lot left its bed. Mirrors the crop end reasons this
 * module needs, kept local so the lot module does not reach into the crops.
 */
export type SownSeedEndReason =
  'harvested' | 'dead' | 'not_germinated' | 'thinned' | 'handed_over';

/** One crop sown from a lot, as the germination ratio reads it; days are `YYYY-MM-DD`. */
export type SownSeed = {
  readonly id: string;
  readonly sowingBedId: string;
  readonly sownAt: string;
  readonly holeId?: string;
  readonly germinatedAt?: string;
  readonly removed: boolean;
  readonly endReason?: SownSeedEndReason;
  /** Still in the `seeded` growth status. */
  readonly seeded: boolean;
};
