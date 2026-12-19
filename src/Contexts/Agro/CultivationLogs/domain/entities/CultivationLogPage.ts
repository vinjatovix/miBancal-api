import type { CultivationLogEntry } from './CultivationLogEntry.js';
import type { CultivationLogPosition } from './types/index.js';

export type CultivationLogPage = {
  entries: CultivationLogEntry[];
  /** Position of the last entry; present only when more entries follow. */
  next?: CultivationLogPosition;
};
