import type {
  CultivationLogDetails,
  UncheckedDetails
} from './CultivationLogDetails.js';
import type { CultivationLogScope } from './CultivationLogScope.js';
import type { CultivationLogType } from './CultivationLogType.js';

export interface CropSnapshot {
  plantInstanceId: string;
  plantId: string;
}

export type CultivationLogEntryPrimitives = {
  id: string;
  userId: string;
  scope: CultivationLogScope;
  bedId: string;
  plantInstanceId?: string;
  /** 1 to 1000 different ids, in the order sent; only with scope `crops`. */
  plantInstanceIds?: string[];
  plantId?: string;
  type: CultivationLogType;
  date: string;
  details?: CultivationLogDetails;
  notes?: string;
  recordedAt: Date;
  bedName?: string | null;
  locationId?: string | null;
  locationName?: string | null;
  originBedName?: string | null;
  cropsSnapshot?: CropSnapshot[];
  recordedBy?: string;
  originLocationId?: string;
  originLocationName?: string;
  /**
   * Only the erasure of the author and the crops of a sowing change an entry;
   * absent is `0`.
   */
  version?: number;
};

export type StoredCultivationLogEntry = Omit<
  CultivationLogEntryPrimitives,
  'scope' | 'type' | 'details'
> & {
  scope: string;
  type: string;
  details?: UncheckedDetails;
};
