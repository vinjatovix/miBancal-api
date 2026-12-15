import type { BedEnvironment } from './BedEnvironment.js';
import type { BedType } from './BedType.js';

export type BedClassification = {
  environment?: BedEnvironment;
  bedType?: BedType;
};

export const pickBedClassification = ({
  environment,
  bedType
}: {
  environment?: BedEnvironment | undefined;
  bedType?: BedType | undefined;
}): BedClassification => ({
  ...(environment !== undefined && { environment }),
  ...(bedType !== undefined && { bedType })
});
