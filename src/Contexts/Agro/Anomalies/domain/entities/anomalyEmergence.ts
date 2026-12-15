import {
  PestEmergence,
  type PestEmergenceChanges
} from '../emergence/index.js';
import {
  assertBlockFitsCategory,
  assertStoredBlockFitsCategory,
  type CategoryScope
} from './categoryScopedBlock.js';
import type { AnomalyCategory } from './types/AnomalyCategory.js';
import type { AnomalyGuidanceChanges } from './types/AnomalyGuidanceChanges.js';
import type { AnomalyProps } from './types/AnomalyProps.js';

const EMERGENCE_SCOPE: CategoryScope<'emergence'> = {
  field: 'emergence',
  allowedOn: ['pest'],
  notAllowedReason: 'is only allowed on pests',
  categoryChangeReason:
    'cannot change while the anomaly has an emergence model; send `emergence: null` to remove it'
};

export const assertEmergenceFitsCategory = (
  changes: AnomalyGuidanceChanges,
  stored: Pick<AnomalyProps, 'category' | 'emergence'>
): void => assertBlockFitsCategory(EMERGENCE_SCOPE, changes, stored);

export const applyEmergenceChange = (
  draft: AnomalyProps,
  change: PestEmergenceChanges | null | undefined
): void => {
  if (change === undefined) return;
  if (change === null) {
    delete draft.emergence;
    return;
  }
  const model =
    draft.emergence === undefined
      ? PestEmergence.fromChanges(change)
      : PestEmergence.fromPrimitives(draft.emergence).update(change);
  draft.emergence = model.toPrimitives();
};

export const normalisedEmergence = (
  category: AnomalyCategory,
  emergence: AnomalyProps['emergence']
): Pick<AnomalyProps, 'emergence'> => {
  if (emergence === undefined) return {};
  assertStoredBlockFitsCategory(EMERGENCE_SCOPE, category, emergence);
  return {
    emergence: PestEmergence.fromPrimitives(emergence).toPrimitives()
  };
};
