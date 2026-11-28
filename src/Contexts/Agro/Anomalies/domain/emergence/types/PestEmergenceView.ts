import type { PestEmergencePrimitives } from './PestEmergencePrimitives.js';

export type PestEmergenceView = {
  readonly slug: string;
  readonly name: string;
  readonly scientificName?: string;
  readonly emergence: PestEmergencePrimitives;
};
