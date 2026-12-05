import type {
  EmergenceThresholdPrimitives,
  PestEmergenceChanges,
  PestEmergencePrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';

const SOURCE = 'NIBIO VIPS, carrot fly model, 2026, model description';

const startAt = (degreeDays = 260): EmergenceThresholdPrimitives => ({
  point: 'start',
  degreeDays
});

const complete = (
  overrides: Partial<PestEmergencePrimitives> = {}
): PestEmergencePrimitives => ({
  baseTemperature: 5,
  countFrom: { month: 1, day: 1 },
  thresholds: [startAt()],
  sources: [SOURCE],
  ...overrides
});

export const PestEmergenceMother = {
  source: SOURCE,
  startAt,
  complete,

  withUpperCutoff: (upperCutoff = 30): PestEmergencePrimitives =>
    complete({ upperCutoff }),

  allPoints: (): EmergenceThresholdPrimitives[] => [
    startAt(260),
    { point: 'peak', degreeDays: 360, description: 'Peak of the first flight' },
    { point: 'end', degreeDays: 520, approximate: true }
  ],

  withAllPoints: (): PestEmergencePrimitives =>
    complete({ thresholds: PestEmergenceMother.allPoints() }),

  clearingUpperCutoff: (): PestEmergenceChanges => ({ upperCutoff: null }),

  clearingSources: (): PestEmergenceChanges => ({ sources: null })
};
