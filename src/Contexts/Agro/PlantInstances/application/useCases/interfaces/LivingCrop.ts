import type { BedEnvironment } from '../../../../Beds/domain/valueObjects/BedEnvironment.js';

export type LivingCrop = {
  readonly plantInstanceId: string;
  readonly bedId: string;
  readonly plantId: string;
  readonly plantSlug: string;
  readonly environment?: BedEnvironment;
  readonly anomalies?: readonly string[];
};
