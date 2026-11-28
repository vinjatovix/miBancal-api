import type { EmergencePoint } from './EmergencePoint.js';

export type EmergenceCountFromPrimitives = {
  month: number;
  day: number;
};

export type EmergenceThresholdPrimitives = {
  point: EmergencePoint;
  degreeDays: number;
  approximate?: boolean;
  description?: string;
};

export type PestEmergencePrimitives = {
  baseTemperature: number;
  upperCutoff?: number;
  countFrom: EmergenceCountFromPrimitives;
  thresholds: EmergenceThresholdPrimitives[];
  sources?: string[];
};
