import { CropGrowthStatus } from './CropGrowthStatus.js';

export enum CropEndReason {
  HARVESTED = 'harvested',
  DEAD = 'dead',
  MISTAKE = 'mistake',
  NOT_GERMINATED = 'not_germinated',
  THINNED = 'thinned',
  HANDED_OVER = 'handed_over'
}

/** Ends the crop's growth cycle: it gets an end day and counts for rotation. */
export type CycleEndReason = CropEndReason.HARVESTED | CropEndReason.DEAD;

/**
 * Ends only the crop's presence in its bed: growth status kept, never counted
 * for rotation. Only `thinned` has an end day, absent in the oldest ones.
 */
export type PresenceEndReason =
  CropEndReason.MISTAKE | CropEndReason.NOT_GERMINATED | CropEndReason.THINNED;

/**
 * Why a person removes a crop. The other reason, a handover, is only written by
 * the handover itself: it has an end day and keeps the growth status.
 */
export type RemovalReason = CycleEndReason | PresenceEndReason;

export const REMOVAL_REASONS = [
  CropEndReason.HARVESTED,
  CropEndReason.DEAD,
  CropEndReason.MISTAKE,
  CropEndReason.NOT_GERMINATED,
  CropEndReason.THINNED
] as const satisfies readonly RemovalReason[];

export const PRESENCE_END_REASONS: readonly PresenceEndReason[] = [
  CropEndReason.MISTAKE,
  CropEndReason.NOT_GERMINATED,
  CropEndReason.THINNED
];

export const isPresenceEnd = (
  reason: string | undefined
): reason is PresenceEndReason =>
  (PRESENCE_END_REASONS as readonly (string | undefined)[]).includes(reason);

const NEVER_GREW_REASONS: ReadonlySet<CropEndReason> = new Set([
  CropEndReason.MISTAKE,
  CropEndReason.NOT_GERMINATED
]);

export const endsCropThatNeverGrew = (
  reason: CropEndReason | undefined
): boolean => reason !== undefined && NEVER_GREW_REASONS.has(reason);

const FINAL_GROWTH_STATUS: Readonly<Record<CycleEndReason, CropGrowthStatus>> =
  {
    [CropEndReason.HARVESTED]: CropGrowthStatus.HARVESTED,
    [CropEndReason.DEAD]: CropGrowthStatus.DEAD
  };

export const finalGrowthStatusOf = (reason: CycleEndReason): CropGrowthStatus =>
  FINAL_GROWTH_STATUS[reason];
