import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import { ThermalOriginEvent } from '../../../Plants/domain/entities/types/ThermalOriginEvent.js';
import type { PlantThermal } from '../../../Plants/domain/value-objects/PlantThermal.js';
import type { PlantThermalMilestone } from '../../../Plants/domain/value-objects/PlantThermalMilestone.js';
import type { PlantInstance } from '../entities/PlantInstance.js';
import type { CropPlaces, ThermalBed } from './CropPlaces.js';

export type MilestoneStart =
  | {
      readonly state: 'started';
      readonly countsFrom: CalendarDate;
      readonly countsFromEstimated: boolean;
    }
  | { readonly state: 'awaitingTransplant' };

export type StartingCrop = Pick<
  PlantInstance,
  'sownAt' | 'boughtSeedling' | 'residences'
>;

const startedOn = (
  countsFrom: CalendarDate,
  countsFromEstimated = false
): MilestoneStart => ({
  state: 'started',
  countsFrom,
  countsFromEstimated
});

const isSowingDayEstimated = (crop: StartingCrop): boolean =>
  crop.boughtSeedling?.sownAtEstimated === true;

const isSeedbed = (bed: ThermalBed | undefined): boolean =>
  bed?.isSeedbed() === true;

const firstDayOutsideSeedbeds = (
  crop: StartingCrop,
  bedsById: CropPlaces['bedsById']
): CalendarDate | undefined =>
  crop
    .residences()
    .find((residence) => !isSeedbed(bedsById.get(residence.bedId)))?.from;

export const milestoneStart = (
  fromEvent: ThermalOriginEvent,
  crop: StartingCrop,
  bedsById: CropPlaces['bedsById']
): MilestoneStart => {
  if (fromEvent === ThermalOriginEvent.SOWING) {
    return startedOn(crop.sownAt, isSowingDayEstimated(crop));
  }

  const countsFrom = firstDayOutsideSeedbeds(crop, bedsById);

  return countsFrom === undefined
    ? { state: 'awaitingTransplant' }
    : startedOn(countsFrom);
};

export type MilestoneWithStart = {
  readonly milestone: PlantThermalMilestone;
  readonly start: MilestoneStart;
};

export const milestoneStartsOf = (
  thermal: Pick<PlantThermal, 'milestones'>,
  crop: StartingCrop,
  bedsById: CropPlaces['bedsById']
): MilestoneWithStart[] =>
  thermal.milestones.map((milestone) => ({
    milestone,
    start: milestoneStart(milestone.fromEvent, crop, bedsById)
  }));

export const earliestCountsFrom = (
  starts: readonly MilestoneWithStart[]
): CalendarDate | undefined =>
  starts.reduce<CalendarDate | undefined>(
    (earliest, { start }) =>
      start.state === 'started' &&
      (earliest === undefined || start.countsFrom.isBefore(earliest))
        ? start.countsFrom
        : earliest,
    undefined
  );
