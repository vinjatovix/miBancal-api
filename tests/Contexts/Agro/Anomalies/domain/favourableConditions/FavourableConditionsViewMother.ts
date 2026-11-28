import type {
  FavourableConditionsPrimitives,
  FavourableConditionsView
} from '../../../../../../src/Contexts/Agro/Anomalies/domain/favourableConditions/index.js';
import { FavourableConditionsMother } from './FavourableConditionsMother.js';

const base = (
  overrides: Partial<FavourableConditionsView> = {}
): FavourableConditionsView => ({
  slug: 'mildiu',
  name: 'Mildiu',
  category: 'disease',
  scientificName: 'Phytophthora infestans',
  favourableConditions: FavourableConditionsMother.complete(),
  ...overrides
});

export const FavourableConditionsViewMother = {
  base,

  withConditions: (
    conditions: Partial<FavourableConditionsPrimitives>,
    overrides: Partial<FavourableConditionsView> = {}
  ): FavourableConditionsView =>
    base({
      ...overrides,
      favourableConditions: FavourableConditionsMother.complete(conditions)
    }),

  withoutScientificName: (): FavourableConditionsView => {
    const { scientificName: _omitted, ...sheet } = base();
    return sheet;
  },

  pest: (
    overrides: Partial<FavourableConditionsView> = {}
  ): FavourableConditionsView =>
    base({
      slug: 'arana-roja',
      name: 'Araña roja',
      category: 'pest',
      scientificName: 'Tetranychus urticae',
      favourableConditions: FavourableConditionsMother.dry(),
      ...overrides
    }),

  needingWetLeaves: (minHours = 6): FavourableConditionsView =>
    base({
      favourableConditions: FavourableConditionsMother.wetLeaves(minHours)
    }),

  approximate: (): FavourableConditionsView =>
    base({ favourableConditions: FavourableConditionsMother.approximate() })
};
