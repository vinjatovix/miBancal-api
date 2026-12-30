import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { SeedLotId } from '../../../../SeedLots/domain/SeedLotId.js';
import type { BoughtSeedlingChange } from './BoughtSeedlingChange.js';
import type { CropGrowthStatus } from './CropGrowthStatus.js';

/** PATCH changes: an absent field is kept, `null` clears it. */
export type PlantInstanceDetailChanges = {
  growthStatus?: CropGrowthStatus | undefined;
  variety?: string | null | undefined;
  notes?: string | null | undefined;
  sownAt?: CalendarDate | undefined;
  boughtSeedling?: BoughtSeedlingChange;
  /** `false` takes the confirmation back. */
  sownHere?: boolean | undefined;
  seedLotId?: SeedLotId | null | undefined;
  germinatedAt?: CalendarDate | null | undefined;
};
