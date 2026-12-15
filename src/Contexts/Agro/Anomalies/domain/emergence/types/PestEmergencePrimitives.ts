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

export type EmergenceFlightPrimitives = {
  thresholds: EmergenceThresholdPrimitives[];
};

export type PestEmergencePrimitives = {
  baseTemperature: number;
  upperCutoff?: number;
  countFrom: EmergenceCountFromPrimitives;
  flights: EmergenceFlightPrimitives[];
  sources?: string[];
};
