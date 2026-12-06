import type { PestEmergenceView } from '../../../../../../src/Contexts/Agro/Anomalies/application/queries/index.js';
import type {
  EmergenceFlightPrimitives,
  EmergenceThresholdPrimitives,
  PestEmergencePrimitives
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/emergence/index.js';
import { PestEmergenceMother } from './PestEmergenceMother.js';

const base = (
  overrides: Partial<PestEmergenceView> = {}
): PestEmergenceView => ({
  slug: 'mosca-de-la-zanahoria',
  name: 'Mosca de la zanahoria',
  scientificName: 'Psila rosae',
  emergence: PestEmergenceMother.complete(),
  ...overrides
});

export const PestEmergenceViewMother = {
  base,

  withModel: (
    emergence: Partial<PestEmergencePrimitives>,
    overrides: Partial<PestEmergenceView> = {}
  ): PestEmergenceView =>
    base({
      ...overrides,
      emergence: PestEmergenceMother.complete(emergence)
    }),

  startingAt: (
    degreeDays: number,
    emergence: Partial<PestEmergencePrimitives> = {}
  ): PestEmergenceView =>
    PestEmergenceViewMother.withModel({
      ...emergence,
      flights: PestEmergenceMother.singleFlight([
        PestEmergenceMother.startAt(degreeDays)
      ])
    }),

  withThresholds: (
    thresholds: EmergenceThresholdPrimitives[],
    emergence: Partial<PestEmergencePrimitives> = {}
  ): PestEmergenceView =>
    PestEmergenceViewMother.withModel({
      ...emergence,
      flights: PestEmergenceMother.singleFlight(thresholds)
    }),

  withFlights: (
    flights: EmergenceFlightPrimitives[],
    emergence: Partial<PestEmergencePrimitives> = {}
  ): PestEmergenceView =>
    PestEmergenceViewMother.withModel({ ...emergence, flights }),

  thresholdsAt: (
    ...degreeDays: [number, number, number]
  ): EmergenceThresholdPrimitives[] => [
    { point: 'start', degreeDays: degreeDays[0] },
    { point: 'peak', degreeDays: degreeDays[1] },
    { point: 'end', degreeDays: degreeDays[2] }
  ]
};
