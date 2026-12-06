import { CropGrowthStatus } from './CropGrowthStatus.js';

export enum CropEndReason {
  HARVESTED = 'harvested',
  DEAD = 'dead',
  MISTAKE = 'mistake'
}

export type CycleEndReason = CropEndReason.HARVESTED | CropEndReason.DEAD;

const FINAL_GROWTH_STATUS: Readonly<Record<CycleEndReason, CropGrowthStatus>> =
  {
    [CropEndReason.HARVESTED]: CropGrowthStatus.HARVESTED,
    [CropEndReason.DEAD]: CropGrowthStatus.DEAD
  };

export const finalGrowthStatusOf = (reason: CycleEndReason): CropGrowthStatus =>
  FINAL_GROWTH_STATUS[reason];
