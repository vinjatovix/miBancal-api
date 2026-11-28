import {
  FavourableConditions,
  type FavourableConditionsChanges
} from '../favourableConditions/index.js';
import {
  assertBlockFitsCategory,
  assertStoredBlockFitsCategory,
  type CategoryScope
} from './categoryScopedBlock.js';
import type { AnomalyCategory } from './types/AnomalyCategory.js';
import type { AnomalyGuidanceChanges } from './types/AnomalyGuidanceChanges.js';
import type { AnomalyProps } from './types/AnomalyProps.js';

const FAVOURABLE_CONDITIONS_SCOPE: CategoryScope<'favourableConditions'> = {
  field: 'favourableConditions',
  allowedOn: ['disease', 'pest'],
  notAllowedReason: 'is only allowed on diseases and pests',
  categoryChangeReason:
    'cannot change while the anomaly has favourable conditions; send `favourableConditions: null` to remove them'
};

export const assertFavourableConditionsFitCategory = (
  changes: AnomalyGuidanceChanges,
  stored: Pick<AnomalyProps, 'category' | 'favourableConditions'>
): void =>
  assertBlockFitsCategory(FAVOURABLE_CONDITIONS_SCOPE, changes, stored);

export const applyFavourableConditionsChange = (
  draft: AnomalyProps,
  change: FavourableConditionsChanges | null | undefined
): void => {
  if (change === undefined) return;
  if (change === null) {
    delete draft.favourableConditions;
    return;
  }
  const conditions =
    draft.favourableConditions === undefined
      ? FavourableConditions.fromChanges(change)
      : FavourableConditions.fromPrimitives(draft.favourableConditions).update(
          change
        );
  draft.favourableConditions = conditions.toPrimitives();
};

export const normalisedFavourableConditions = (
  category: AnomalyCategory,
  conditions: AnomalyProps['favourableConditions']
): Pick<AnomalyProps, 'favourableConditions'> => {
  if (conditions === undefined) return {};
  assertStoredBlockFitsCategory(
    FAVOURABLE_CONDITIONS_SCOPE,
    category,
    conditions
  );
  return {
    favourableConditions:
      FavourableConditions.fromPrimitives(conditions).toPrimitives()
  };
};
