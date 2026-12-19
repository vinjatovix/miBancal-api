import type {
  CultivationLogDetails,
  UncheckedDetails
} from './CultivationLogDetails.js';
import type { CultivationLogScope } from './CultivationLogScope.js';
import type { CultivationLogType } from './CultivationLogType.js';

export type CultivationLogEntryPrimitives = {
  id: string;
  userId: string;
  scope: CultivationLogScope;
  bedId: string;
  plantInstanceId?: string;
  plantId?: string;
  type: CultivationLogType;
  date: string;
  details?: CultivationLogDetails;
  notes?: string;
  recordedAt: Date;
};

export type StoredCultivationLogEntry = Omit<
  CultivationLogEntryPrimitives,
  'scope' | 'type' | 'details'
> & {
  scope: string;
  type: string;
  details?: UncheckedDetails;
};
