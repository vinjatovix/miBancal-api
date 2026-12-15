import type { AnomalyRemedyPrimitives } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/AnomalyRemedyPrimitives.js';
import type { RemedyPurpose } from '../../../../../../src/Contexts/Agro/Anomalies/domain/entities/types/RemedyPurpose.js';
import type { SupportResourcePrimitives } from '../../../../../../src/Contexts/Agro/shared/domain/supportResource/index.js';

export const AnomalyRemedyMother = {
  of: (input: string, purposes?: RemedyPurpose[]): AnomalyRemedyPrimitives => ({
    input,
    ...(purposes !== undefined ? { purposes } : {})
  }),

  withResources: (
    input: string,
    resources: SupportResourcePrimitives[]
  ): AnomalyRemedyPrimitives => ({ input, resources }),

  mildiuList: (): AnomalyRemedyPrimitives[] => [
    AnomalyRemedyMother.of('caldo-bordeles', ['curative']),
    AnomalyRemedyMother.of('cola-caballo', ['curative']),
    AnomalyRemedyMother.of('infusion-manzanilla', ['preventive', 'curative'])
  ]
};
