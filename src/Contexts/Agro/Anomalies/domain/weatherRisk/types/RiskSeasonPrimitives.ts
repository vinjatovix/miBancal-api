import type { MeanTemperatureBandPrimitives } from './MeanTemperatureBandPrimitives.js';

export type RiskSeasonPrimitives = {
  months: number[];
  meanTemperature: MeanTemperatureBandPrimitives;
  approximate?: boolean;
  sources?: string[];
};

export type RiskSeasonChanges = {
  months?: number[];
  meanTemperature?: MeanTemperatureBandPrimitives;
  approximate?: boolean | null;
  sources?: string[] | null;
};
