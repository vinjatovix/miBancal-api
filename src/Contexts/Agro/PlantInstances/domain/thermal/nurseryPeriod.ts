import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { PlantInstance } from '../entities/PlantInstance.js';
import type { CropResidence } from '../entities/types/index.js';

export type NurseryPeriod = {
  readonly from: CalendarDate;
  readonly until: CalendarDate;
  readonly residence: CropResidence;
};

export type NurseryCrop = Pick<
  PlantInstance,
  'sownAt' | 'boughtSeedling' | 'residences'
>;

export const nurseryPeriodOf = (
  crop: NurseryCrop
): NurseryPeriod | undefined => {
  const plantedAt = crop.boughtSeedling?.plantedAt;
  const residence = crop.residences()[0];

  if (
    plantedAt === undefined ||
    residence === undefined ||
    !crop.sownAt.isBefore(plantedAt)
  ) {
    return undefined;
  }

  return { from: crop.sownAt, until: plantedAt, residence };
};
