import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { PlantInstance } from '../entities/PlantInstance.js';
import type { CropResidence } from '../entities/types/index.js';

/** The days that a crop grew somewhere else, before its first bed here. */
export type NurseryPeriod = {
  readonly from: CalendarDate;
  readonly until: CalendarDate;
  readonly residence: CropResidence;
};

export type NurseryCrop = Pick<
  PlantInstance,
  'sownAt' | 'boughtSeedling' | 'arrival' | 'residences'
>;

export const nurseryPeriodOf = (
  crop: NurseryCrop
): NurseryPeriod | undefined => {
  const until = crop.boughtSeedling?.plantedAt ?? crop.arrival?.arrivedAt;
  const residence = crop.residences()[0];

  if (
    until === undefined ||
    residence === undefined ||
    !crop.sownAt.isBefore(until)
  ) {
    return undefined;
  }

  return { from: crop.sownAt, until, residence };
};
