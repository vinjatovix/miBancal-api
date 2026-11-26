import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { PlantThermal } from '../../../Plants/domain/value-objects/PlantThermal.js';
import type { PlantThermalMilestone } from '../../../Plants/domain/value-objects/PlantThermalMilestone.js';
import { CropDayLedger } from './CropDayLedger.js';
import { MilestoneProjector } from './MilestoneProjector.js';
import {
  earliestCountsFrom,
  milestoneStartsOf,
  type MilestoneWithStart
} from './milestoneStart.js';
import { nurseryPeriodOf } from './nurseryPeriod.js';
import type { SiteWeather } from './SiteWeather.js';
import {
  thermalEligibilityOf,
  type ThermalCropContext
} from './thermalEligibility.js';
import {
  ThermalWarning,
  UnavailableReason,
  type CropThermalProgressPrimitives,
  type MilestoneBase,
  type MilestoneProgress,
  type MilestoneProgressPrimitives,
  type MilestoneProjection,
  type MilestoneProjectionPrimitives
} from './types/index.js';

export type UnavailableThermalProgress = {
  readonly status: 'unavailable';
  readonly reason: UnavailableReason;
};

export type TrackedThermalProgress = {
  readonly status: 'tracked';
  readonly asOf: CalendarDate;
  readonly milestones: readonly MilestoneProgress[];
  readonly warnings: readonly ThermalWarning[];
  readonly daysIndoors: number;
  readonly daysWithoutWeather: number;
};

export type CropThermalProgress =
  UnavailableThermalProgress | TrackedThermalProgress;

export type ThermalProgressInput = ThermalCropContext & {
  readonly weatherBySite: ReadonlyMap<string, SiteWeather>;
};

type TrackingContext = {
  readonly ledger: CropDayLedger;
  readonly weather: SiteWeather;
  readonly thermal: PlantThermal;
};

const unavailable = (reason: UnavailableReason): CropThermalProgress => ({
  status: 'unavailable',
  reason
});

const laterOf = (a: CalendarDate, b: CalendarDate): CalendarDate =>
  a.isBefore(b) ? b : a;

const percentOf = (accumulatedGdd: number, targetGdd: number): number =>
  Math.min(100, Math.round((accumulatedGdd / targetGdd) * 100));

const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

const baseOf = (milestone: PlantThermalMilestone): MilestoneBase => ({
  milestone: milestone.milestone,
  fromEvent: milestone.fromEvent,
  targetGdd: milestone.targetGdd,
  approximate: milestone.approximate
});

type CountingStart = {
  readonly countsFrom: CalendarDate;
  readonly countsFromEstimated: boolean;
};

const startedProgress = (
  base: MilestoneBase,
  { countsFrom, countsFromEstimated }: CountingStart,
  { ledger, weather, thermal }: TrackingContext
): MilestoneProgress => {
  const accumulatedGdd = ledger.sumFrom(countsFrom);
  const reachedAt =
    accumulatedGdd >= base.targetGdd
      ? ledger.reachedOn(countsFrom, base.targetGdd)
      : undefined;

  if (reachedAt !== undefined) {
    return {
      ...base,
      state: 'reached',
      countsFrom,
      countsFromEstimated,
      accumulatedGdd,
      percent: 100,
      reachedAt
    };
  }

  return {
    ...base,
    state: 'counting',
    countsFrom,
    countsFromEstimated,
    accumulatedGdd,
    percent: percentOf(accumulatedGdd, base.targetGdd),
    projection: MilestoneProjector.project({
      startDay: laterOf(weather.today, countsFrom),
      remainingGdd: base.targetGdd - accumulatedGdd,
      weather,
      profile: thermal
    })
  };
};

const milestoneProgressOf = (
  { milestone, start }: MilestoneWithStart,
  context: TrackingContext
): MilestoneProgress => {
  const base = baseOf(milestone);

  return start.state === 'awaitingTransplant'
    ? { ...base, state: 'awaitingTransplant' }
    : startedProgress(base, start, context);
};

const warningsOf = (
  input: ThermalProgressInput,
  ledger: CropDayLedger
): ThermalWarning[] => {
  const inGreenhouseNow =
    input.places.bedsById.get(input.crop.bedId)?.environment === 'greenhouse';

  return [
    ...(inGreenhouseNow || ledger.visitedGreenhouse
      ? [ThermalWarning.greenhouse]
      : []),
    ...(ledger.includesNurseryDays ? [ThermalWarning.nursery] : [])
  ];
};

const trackedProgress = (
  input: ThermalProgressInput,
  thermal: PlantThermal,
  weather: SiteWeather
): TrackedThermalProgress => {
  const starts = milestoneStartsOf(thermal, input.crop, input.places.bedsById);
  const ledger = CropDayLedger.build({
    residences: input.crop.residences(),
    places: input.places,
    weatherBySite: input.weatherBySite,
    profile: thermal,
    from: earliestCountsFrom(starts) ?? weather.today,
    today: weather.today,
    nursery: nurseryPeriodOf(input.crop)
  });
  const context = { ledger, weather, thermal };

  return {
    status: 'tracked',
    asOf: weather.today,
    milestones: starts.map((start) => milestoneProgressOf(start, context)),
    warnings: warningsOf(input, ledger),
    daysIndoors: ledger.daysIndoors,
    daysWithoutWeather: ledger.daysWithoutWeather
  };
};

export const assessCropThermalProgress = (
  input: ThermalProgressInput
): CropThermalProgress => {
  const eligibility = thermalEligibilityOf(input);

  if (!eligibility.eligible) {
    return unavailable(eligibility.reason);
  }

  const weather = input.weatherBySite.get(eligibility.siteId);

  return weather === undefined
    ? unavailable(UnavailableReason.noSiteCoordinates)
    : trackedProgress(input, eligibility.thermal, weather);
};

const projectionToPrimitives = (
  projection: MilestoneProjection
): MilestoneProjectionPrimitives => {
  switch (projection.kind) {
    case 'forecast':
      return { kind: 'forecast', expectedAt: projection.expectedAt.toString() };
    case 'unavailable':
      return { kind: 'unavailable', reason: projection.reason };
    case 'typicalRange':
      return 'latestAt' in projection
        ? {
            kind: 'typicalRange',
            earliestAt: projection.earliestAt.toString(),
            latestAt: projection.latestAt.toString()
          }
        : {
            kind: 'typicalRange',
            earliestAt: projection.earliestAt.toString(),
            latestAfter: projection.latestAfter.toString()
          };
  }
};

const estimatedStartOf = ({
  countsFromEstimated
}: {
  readonly countsFromEstimated: boolean;
}): { countsFromEstimated?: true } =>
  countsFromEstimated ? { countsFromEstimated: true } : {};

const milestoneToPrimitives = (
  progress: MilestoneProgress
): MilestoneProgressPrimitives => {
  const base = {
    milestone: progress.milestone,
    fromEvent: progress.fromEvent,
    targetGdd: oneDecimal(progress.targetGdd),
    approximate: progress.approximate
  };

  switch (progress.state) {
    case 'awaitingTransplant':
      return { ...base, state: 'awaitingTransplant' };
    case 'counting':
      return {
        ...base,
        state: 'counting',
        countsFrom: progress.countsFrom.toString(),
        ...estimatedStartOf(progress),
        accumulatedGdd: oneDecimal(progress.accumulatedGdd),
        percent: progress.percent,
        projection: projectionToPrimitives(progress.projection)
      };
    case 'reached':
      return {
        ...base,
        state: 'reached',
        countsFrom: progress.countsFrom.toString(),
        ...estimatedStartOf(progress),
        accumulatedGdd: oneDecimal(progress.accumulatedGdd),
        percent: 100,
        reachedAt: progress.reachedAt.toString()
      };
  }
};

export const thermalProgressToPrimitives = (
  progress: CropThermalProgress
): CropThermalProgressPrimitives =>
  progress.status === 'unavailable'
    ? { status: 'unavailable', reason: progress.reason }
    : {
        status: 'tracked',
        asOf: progress.asOf.toString(),
        milestones: progress.milestones.map(milestoneToPrimitives),
        warnings: [...progress.warnings],
        daysIndoors: progress.daysIndoors,
        daysWithoutWeather: progress.daysWithoutWeather
      };
