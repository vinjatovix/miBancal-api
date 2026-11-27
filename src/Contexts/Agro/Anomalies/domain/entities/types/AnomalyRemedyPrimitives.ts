import type { SupportResourcePrimitives } from '../../../../shared/domain/supportResource/index.js';
import type { RemedyPurpose } from './RemedyPurpose.js';

export type AnomalyRemedyPrimitives = {
  input: string;
  purposes?: RemedyPurpose[];
  resources?: SupportResourcePrimitives[];
};
