import type { ArrayFilter } from '../../../../../../shared/domain/query/interfaces/ArrayFilter.js';
import type { DayRange } from '../../../../../../shared/domain/query/interfaces/DayRange.js';
import type { ExactFilter } from '../../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type { ReminderStatus } from './ReminderStatus.js';
import type { ReminderType } from './ReminderType.js';

export interface ReminderFilter {
  status?: ExactFilter<ReminderStatus>;
  type?: ExactFilter<ReminderType>;
  bedId?: ExactFilter<string>;
  plantInstanceIds?: ArrayFilter<string>;
  scheduledDate?: DayRange;
  anomaly?: ExactFilter<string>;
}
