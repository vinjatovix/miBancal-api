import type { ArrayFilter } from '../../../../../../shared/domain/query/interfaces/ArrayFilter.js';
import type { ExactFilter } from '../../../../../../shared/domain/query/interfaces/ExactFilter.js';
import type { RangeFilter } from '../../../../../../shared/domain/query/interfaces/RangeFilter.js';
import type { StringFilter } from '../../../../../../shared/domain/query/interfaces/StringFilter.js';
import type { PlantLifecycleValue } from './PlantLifecycleValue.js';
import type { PlantStatus } from './PlantStatus.js';

export interface PlantFilter {
  id?: ExactFilter<string> & { nin?: string[] };
  bookmarked?: ExactFilter<boolean>;
  identity?: StringFilter;
  family?: ExactFilter<string>;
  genus?: ExactFilter<string>;
  anomaly?: ExactFilter<string>;
  lifeCycle?: ExactFilter<PlantLifecycleValue>;
  spacingCm?: RangeFilter;
  sowingMonths?: ArrayFilter<number>;
  sowingMethod?: ExactFilter<'direct' | 'starter'>;
  soilPh?: RangeFilter;
  soilAvailableDepthCm?: RangeFilter;
  lightHoursMin?: RangeFilter;
  lightType?: StringFilter;
  rootSystem?: StringFilter;
  edible?: ExactFilter<boolean>;
  toxic?: ExactFilter<boolean>;
  status?: ExactFilter<PlantStatus>;
}
