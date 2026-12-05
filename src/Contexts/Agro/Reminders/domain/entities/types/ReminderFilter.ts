import type { ExactFilter } from '../../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type { ReminderStatus } from './ReminderStatus.js';
import type { ReminderType } from './ReminderType.js';

export type DayRange = {
  gte?: string;
  lte?: string;
};

export interface ReminderFilter {
  userId: ExactFilter<string>;
  status?: ExactFilter<ReminderStatus>;
  type?: ExactFilter<ReminderType>;
  bedId?: ExactFilter<string>;
  plantInstanceId?: ExactFilter<string>;
  scheduledDate?: DayRange;
  anomaly?: ExactFilter<string>;
}
