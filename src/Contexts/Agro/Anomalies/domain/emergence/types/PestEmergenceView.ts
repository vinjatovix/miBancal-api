import type { AnomalyRemedyPrimitives } from '../../entities/types/AnomalyRemedyPrimitives.js';
import type { PestEmergencePrimitives } from './PestEmergencePrimitives.js';

export type PestEmergenceView = {
  readonly slug: string;
  readonly name: string;
  readonly scientificName?: string;
  readonly emergence: PestEmergencePrimitives;
  readonly remedies?: readonly AnomalyRemedyPrimitives[];
};
