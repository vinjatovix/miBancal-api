import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { ThermalMilestoneName } from '../../../../Plants/domain/entities/types/ThermalMilestoneName.js';
import type { ThermalOriginEvent } from '../../../../Plants/domain/entities/types/ThermalOriginEvent.js';
import type { DegreeDayProjection } from '../../../../shared/domain/degreeDays/index.js';

export type MilestoneBase = {
  readonly milestone: ThermalMilestoneName;
  readonly fromEvent: ThermalOriginEvent;
  readonly targetGdd: number;
  readonly approximate: boolean;
};

export type AwaitingTransplantMilestone = MilestoneBase & {
  readonly state: 'awaitingTransplant';
};

export type CountingMilestone = MilestoneBase & {
  readonly state: 'counting';
  readonly countsFrom: CalendarDate;
  readonly countsFromEstimated: boolean;
  readonly accumulatedGdd: number;
  readonly percent: number;
  readonly projection: DegreeDayProjection;
};

export type ReachedMilestone = MilestoneBase & {
  readonly state: 'reached';
  readonly countsFrom: CalendarDate;
  readonly countsFromEstimated: boolean;
  readonly accumulatedGdd: number;
  readonly percent: 100;
  readonly reachedAt: CalendarDate;
};

export type MilestoneProgress =
  AwaitingTransplantMilestone | CountingMilestone | ReachedMilestone;
