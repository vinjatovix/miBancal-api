import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { BoughtSeedlingChange } from '../../domain/entities/types/index.js';

export type BoughtSeedlingChangeInput =
  | {
      plantedAt?: string | undefined;
      sownAtEstimated?: boolean | undefined;
    }
  | null
  | undefined;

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
    })
  };
};
