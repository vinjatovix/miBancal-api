import { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  BoughtSeedling,
  nurseryName
} from '../../domain/value-objects/index.js';

export type BoughtSeedlingPlacementInput = {
  plantedAt: string;
  sownAtEstimated?: boolean | undefined;
  nursery?: string | undefined;
};

export const parseBoughtSeedlingPlacement = (
  input: BoughtSeedlingPlacementInput | undefined,
  fieldPrefix: string
): BoughtSeedling | undefined =>
  input === undefined
    ? undefined
    : BoughtSeedling.create({
        plantedAt: CalendarDate.parse(
          input.plantedAt,
          `${fieldPrefix}boughtSeedling.plantedAt`
        ),
        sownAtEstimated: input.sownAtEstimated ?? false,
        nursery:
          input.nursery === undefined
            ? undefined
            : nurseryName(input.nursery, `${fieldPrefix}boughtSeedling.nursery`)
      });
