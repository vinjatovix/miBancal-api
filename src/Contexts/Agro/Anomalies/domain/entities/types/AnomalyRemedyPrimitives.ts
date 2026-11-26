import type { RemedyPurpose } from './RemedyPurpose.js';

export type AnomalyRemedyPrimitives = {
  input: string;
  purposes?: RemedyPurpose[];
};
