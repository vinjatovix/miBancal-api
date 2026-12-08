import type { MeanTemperatureBandPrimitives } from './MeanTemperatureBandPrimitives.js';

export type InfectionCriteriaPrimitives = {
  minimumTemperature?: number;
  meanTemperature?: MeanTemperatureBandPrimitives;
  humidHours?: number;
  minimumPrecipitation?: number;
  consecutiveDays: number;
  approximate?: boolean;
  sources?: string[];
};

export type InfectionCriteriaChanges = {
  minimumTemperature?: number | null;
  meanTemperature?: MeanTemperatureBandPrimitives | null;
  humidHours?: number | null;
  minimumPrecipitation?: number | null;
  consecutiveDays?: number;
  approximate?: boolean | null;
  sources?: string[] | null;
};
