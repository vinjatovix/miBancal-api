import type { BedEnvironment } from '../../valueObjects/BedEnvironment.js';
import type { BedType } from '../../valueObjects/BedType.js';

export type BedClassificationChanges = {
  environment?: BedEnvironment | null;
  bedType?: BedType | null;
};
