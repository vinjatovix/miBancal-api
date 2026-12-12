import type {
  EmergenceCountFromPrimitives,
  EmergenceFlightPrimitives
} from './PestEmergencePrimitives.js';

export type PestEmergenceChanges = {
  baseTemperature?: number;
  upperCutoff?: number | null;
  countFrom?: EmergenceCountFromPrimitives;
  flights?: EmergenceFlightPrimitives[];
  sources?: string[] | null;
};
