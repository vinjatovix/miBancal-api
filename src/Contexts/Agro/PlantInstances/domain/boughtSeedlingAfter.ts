import {
  mergePatchField,
  patchField
} from '../../../../shared/domain/utils/patchField.js';
import { InvalidArgumentException } from '../../../shared/domain/errors/index.js';
import type { BoughtSeedlingChange } from './entities/types/index.js';
import { BoughtSeedling } from './value-objects/index.js';

type BoughtSeedlingFields = Exclude<BoughtSeedlingChange, null | undefined>;

const convertedWith = ({
  plantedAt,
  sownAtEstimated,
  nursery
}: BoughtSeedlingFields): BoughtSeedling => {
  if (plantedAt === undefined) {
    throw new InvalidArgumentException(
      'A crop becomes a bought seedling only with its planting day',
      { 'boughtSeedling.plantedAt': 'is required to record a bought seedling' }
    );
  }

  return BoughtSeedling.create({
    plantedAt,
    sownAtEstimated: sownAtEstimated ?? false,
    nursery: patchField(nursery, undefined)
  });
};

const correctedWith = (
  { plantedAt, sownAtEstimated, nursery }: BoughtSeedlingFields,
  current: BoughtSeedling
): BoughtSeedling =>
  BoughtSeedling.create({
    plantedAt: plantedAt ?? current.plantedAt,
    sownAtEstimated: sownAtEstimated ?? current.sownAtEstimated,
    nursery: patchField(nursery, current.nursery)
  });

export const boughtSeedlingAfter = (
  change: BoughtSeedlingChange,
  current: BoughtSeedling | undefined
): BoughtSeedling | undefined =>
  mergePatchField(change, current, (fields, existing) =>
    existing === undefined
      ? convertedWith(fields)
      : correctedWith(fields, existing)
  );
