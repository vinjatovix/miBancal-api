import type {
  EmergenceFlightPrimitives,
  EmergenceThresholdPrimitives,
  PestEmergenceChanges,
  PestEmergencePrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';

const SOURCE = 'NIBIO VIPS, carrot fly model, 2026, model description';

const startAt = (degreeDays = 260): EmergenceThresholdPrimitives => ({
  point: 'start',
  degreeDays
});

const peakAt = (degreeDays: number): EmergenceThresholdPrimitives => ({
  point: 'peak',
  degreeDays
});

const endAt = (degreeDays: number): EmergenceThresholdPrimitives => ({
  point: 'end',
  degreeDays
});

const closedFlight = (
  start = 260,
  peak = 360,
  end = 560
): EmergenceFlightPrimitives => ({
  thresholds: [startAt(start), peakAt(peak), endAt(end)]
});

const singleFlight = (
  thresholds: EmergenceThresholdPrimitives[]
): EmergenceFlightPrimitives[] => [{ thresholds }];

const complete = (
  overrides: Partial<PestEmergencePrimitives> = {}
): PestEmergencePrimitives => ({
  baseTemperature: 5,
  countFrom: { month: 1, day: 1 },
  flights: [closedFlight()],
  sources: [SOURCE],
  ...overrides
});

export const PestEmergenceMother = {
  source: SOURCE,
  startAt,
  peakAt,
  endAt,
  closedFlight,
  singleFlight,
  complete,

  withFlights: (
    flights: EmergenceFlightPrimitives[],
    overrides: Partial<PestEmergencePrimitives> = {}
  ): PestEmergencePrimitives => complete({ ...overrides, flights }),

  withThresholds: (
    thresholds: EmergenceThresholdPrimitives[],
    overrides: Partial<PestEmergencePrimitives> = {}
  ): PestEmergencePrimitives =>
    complete({ ...overrides, flights: singleFlight(thresholds) }),

  withUpperCutoff: (upperCutoff = 30): PestEmergencePrimitives =>
    complete({ upperCutoff }),

  allPoints: (): EmergenceThresholdPrimitives[] => [
    startAt(260),
    { point: 'peak', degreeDays: 360, description: 'Peak of the first flight' },
    { point: 'end', degreeDays: 520, approximate: true }
  ],

  withAllPoints: (): PestEmergencePrimitives =>
    complete({ flights: singleFlight(PestEmergenceMother.allPoints()) }),

  openSeason: (): PestEmergencePrimitives =>
    complete({ flights: singleFlight([startAt()]) }),

  clearingUpperCutoff: (): PestEmergenceChanges => ({ upperCutoff: null }),

  clearingSources: (): PestEmergenceChanges => ({ sources: null })
};
