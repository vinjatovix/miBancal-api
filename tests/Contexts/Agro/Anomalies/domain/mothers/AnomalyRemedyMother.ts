import type { AnomalyRemedyPrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyRemedyPrimitives.js';
import type { RemedyPurpose } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/RemedyPurpose.js';

export const AnomalyRemedyMother = {
  of: (input: string, purposes?: RemedyPurpose[]): AnomalyRemedyPrimitives => ({
    input,
    ...(purposes !== undefined ? { purposes } : {})
  }),

  mildiuList: (): AnomalyRemedyPrimitives[] => [
    AnomalyRemedyMother.of('caldo-bordeles', ['curative']),
    AnomalyRemedyMother.of('cola-caballo', ['curative']),
    AnomalyRemedyMother.of('infusion-manzanilla', ['preventive', 'curative'])
  ]
};
