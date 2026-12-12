export enum CropGrowthStatus {
  SEEDED = 'seeded',
  PLANTED = 'planted',
  GROWING = 'growing',
  HARVESTED = 'harvested',
  DEAD = 'dead'
}

const TERMINAL_GROWTH_STATUSES: ReadonlySet<CropGrowthStatus> = new Set([
  CropGrowthStatus.HARVESTED,
  CropGrowthStatus.DEAD
]);

export const isTerminalGrowthStatus = (status: CropGrowthStatus): boolean =>
  TERMINAL_GROWTH_STATUSES.has(status);
