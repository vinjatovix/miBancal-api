import type {
  EmergenceCountFromPrimitives,
  EmergenceThresholdPrimitives
} from './PestEmergencePrimitives.js';

export type PestEmergenceChanges = {
  baseTemperature?: number;
  upperCutoff?: number | null;
  countFrom?: EmergenceCountFromPrimitives;
  thresholds?: EmergenceThresholdPrimitives[];
  sources?: string[] | null;
};
