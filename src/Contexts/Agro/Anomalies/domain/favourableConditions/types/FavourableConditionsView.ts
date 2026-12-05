import type { AnomalyRemedyPrimitives } from '../../entities/types/AnomalyRemedyPrimitives.js';
import type { FavourableConditionsPrimitives } from './FavourableConditionsPrimitives.js';

export type FavourableConditionsCategory = 'disease' | 'pest';

export type FavourableConditionsView = {
  readonly slug: string;
  readonly name: string;
  readonly category: FavourableConditionsCategory;
  readonly scientificName?: string;
  readonly favourableConditions: FavourableConditionsPrimitives;
  readonly remedies?: readonly AnomalyRemedyPrimitives[];
};
