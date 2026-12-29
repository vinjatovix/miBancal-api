import type { DayRange } from '../../../../../../shared/domain/query/interfaces/DayRange.js';
import type { ExactFilter } from '../../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type { CultivationLogScope } from './CultivationLogScope.js';
import type { CultivationLogType } from './CultivationLogType.js';

/** A point in the order of the log; no entry needs to stand there. */
export type CultivationLogPosition = {
  date: string;
  recordedAt: Date;
  id: string;
};

export type CultivationLogDirection = 'asc' | 'desc';

export const DEFAULT_LOG_DIRECTION: CultivationLogDirection = 'desc';

export type CultivationLogFilter = {
  type?: ExactFilter<CultivationLogType> | undefined;
  scope?: ExactFilter<CultivationLogScope> | undefined;
  bedId?: ExactFilter<string> | undefined;
  plantInstanceId?: ExactFilter<string> | undefined;
  date?: DayRange | undefined;
};

export type CultivationLogPageQuery = {
  filter?: CultivationLogFilter;
  direction: CultivationLogDirection;
  limit: number;
  /** The page starts right after it. */
  after?: CultivationLogPosition;
};
