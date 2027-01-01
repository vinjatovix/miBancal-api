import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { BoughtSeedlingChange } from '../../domain/entities/types/index.js';
import { nurseryName } from '../../domain/value-objects/index.js';

export type BoughtSeedlingChangeInput =
  | {
      plantedAt?: string | undefined;
      sownAtEstimated?: boolean | undefined;
      nursery?: string | null | undefined;
    }
  | null
  | undefined;

const parseNurseryChange = (
  nursery: string | null,
  fieldPrefix: string
): string | null =>
  nursery === null
    ? null
    : nurseryName(nursery, `${fieldPrefix}boughtSeedling.nursery`);

export const parseBoughtSeedlingChange = (
  input: BoughtSeedlingChangeInput,
  fieldPrefix: string
): BoughtSeedlingChange => {
  if (input === null || input === undefined) return input;

  return {
    ...(input.plantedAt !== undefined && {
      plantedAt: CalendarDate.parse(
        input.plantedAt,
        `${fieldPrefix}boughtSeedling.plantedAt`
      )
    }),
    ...(input.sownAtEstimated !== undefined && {
      sownAtEstimated: input.sownAtEstimated
    }),
    ...(input.nursery !== undefined && {
      nursery: parseNurseryChange(input.nursery, fieldPrefix)
    })
  };
};
