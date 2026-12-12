import type { ThermalMilestoneName } from './ThermalMilestoneName.js';
import type { ThermalOriginEvent } from './ThermalOriginEvent.js';

export type PlantThermalMilestonePrimitives = {
  milestone: ThermalMilestoneName;
  targetGdd: number;
  fromEvent: ThermalOriginEvent;
  description?: string;
  approximate?: boolean;
};

export type PlantThermalPrimitives = {
  baseTemperature: number;
  upperCutoff?: number;
  milestones: PlantThermalMilestonePrimitives[];
  sources?: string[];
};
