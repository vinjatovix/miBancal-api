import type { ThermalMilestoneName } from '../../../../Plants/domain/entities/types/ThermalMilestoneName.js';
import type { ThermalOriginEvent } from '../../../../Plants/domain/entities/types/ThermalOriginEvent.js';
import type { DegreeDayProjectionPrimitives } from '../../../../shared/domain/degreeDays/index.js';
import type { ThermalWarning, UnavailableReason } from './ThermalCodes.js';

type MilestoneBasePrimitives = {
  milestone: ThermalMilestoneName;
  fromEvent: ThermalOriginEvent;
  targetGdd: number;
  approximate: boolean;
};

export type MilestoneProgressPrimitives =
  | (MilestoneBasePrimitives & { state: 'awaitingTransplant' })
  | (MilestoneBasePrimitives & {
      state: 'counting';
      countsFrom: string;
      countsFromEstimated?: true;
      accumulatedGdd: number;
      percent: number;
      projection: DegreeDayProjectionPrimitives;
    })
  | (MilestoneBasePrimitives & {
      state: 'reached';
      countsFrom: string;
      countsFromEstimated?: true;
      accumulatedGdd: number;
      percent: 100;
      reachedAt: string;
    });

export type CropThermalProgressPrimitives =
  | { status: 'unavailable'; reason: UnavailableReason }
  | {
      status: 'tracked';
      asOf: string;
      milestones: MilestoneProgressPrimitives[];
      warnings: ThermalWarning[];
      daysIndoors: number;
      daysWithoutWeather: number;
    };
