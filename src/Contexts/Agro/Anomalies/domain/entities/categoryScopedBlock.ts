import { InvalidArgumentException } from '../../../../shared/domain/errors/index.js';
import type { AnomalyCategory } from './types/AnomalyCategory.js';

export type CategoryScope<Field extends string> = {
  readonly field: Field;
  readonly allowedOn: readonly AnomalyCategory[];
  readonly notAllowedReason: string;
  readonly categoryChangeReason: string;
};

type SentBlock<Field extends string> = {
  readonly category?: AnomalyCategory;
} & { readonly [K in Field]?: object | null };

type StoredBlock<Field extends string> = {
  readonly category: AnomalyCategory;
} & { readonly [K in Field]?: object };

const refuse = (field: string, reason: string): never => {
  throw new InvalidArgumentException(`${field} ${reason}`, { [field]: reason });
};

const allows = <Field extends string>(
  scope: CategoryScope<Field>,
  category: AnomalyCategory
): boolean => scope.allowedOn.includes(category);

// Judged on the resulting anomaly, before the block is merged, so that a
// partial block sent to a category that does not allow it is refused as not
// allowed, not as incomplete.
export const assertBlockFitsCategory = <Field extends string>(
  scope: CategoryScope<Field>,
  changes: SentBlock<Field>,
  stored: StoredBlock<Field>
): void => {
  if (allows(scope, changes.category ?? stored.category)) return;
  const sent = changes[scope.field];
  if (sent) refuse(scope.field, scope.notAllowedReason);
  if (sent === undefined && stored[scope.field] !== undefined) {
    refuse('category', scope.categoryChangeReason);
  }
};

export const assertStoredBlockFitsCategory = <Field extends string>(
  scope: CategoryScope<Field>,
  category: AnomalyCategory,
  block: object | undefined
): void => {
  if (block !== undefined && !allows(scope, category)) {
    refuse(scope.field, scope.notAllowedReason);
  }
};
