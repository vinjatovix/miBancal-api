import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';

export type BoughtSeedlingChange =
  | undefined
  | null
  | {
      plantedAt?: CalendarDate;
      sownAtEstimated?: boolean;
      nursery?: string | null | undefined;
    };
