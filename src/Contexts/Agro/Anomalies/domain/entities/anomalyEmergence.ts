import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import {
  PestEmergence,
  type PestEmergenceChanges
} from '../emergence/index.js';
import type { AnomalyCategory } from './types/AnomalyCategory.js';
import type { AnomalyGuidanceChanges } from './types/AnomalyGuidanceChanges.js';
import type { AnomalyProps } from './types/AnomalyProps.js';

const refuse = (field: 'category' | 'emergence', reason: string): never => {
  throw new InvalidArgumentException(`${field} ${reason}`, { [field]: reason });
};

const refuseOnNonPest = (): never =>
  refuse('emergence', 'is only allowed on pests');

// Judged on the resulting anomaly, before the model is merged, so that a
// partial model sent to a disease is refused as not allowed, not as incomplete.
export const assertEmergenceFitsCategory = (
  changes: AnomalyGuidanceChanges,
  stored: Pick<AnomalyProps, 'category' | 'emergence'>
): void => {
  if ((changes.category ?? stored.category) === 'pest') return;
  if (changes.emergence) refuseOnNonPest();
  if (changes.emergence === undefined && stored.emergence !== undefined) {
    refuse(
      'category',
      'cannot change while the anomaly has an emergence model; send `emergence: null` to remove it'
    );
  }
};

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
  if (category !== 'pest') refuseOnNonPest();
  return {
    emergence: PestEmergence.fromPrimitives(emergence).toPrimitives()
  };
};
