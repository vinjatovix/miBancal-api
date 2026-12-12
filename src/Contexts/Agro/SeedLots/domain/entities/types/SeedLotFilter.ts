import type { ExactFilter } from '../../../../../../shared/domain/query/interfaces/ExactFilter.js';

export interface SeedLotFilter {
  userId: ExactFilter<string>;
  plantId?: ExactFilter<string>;
}
