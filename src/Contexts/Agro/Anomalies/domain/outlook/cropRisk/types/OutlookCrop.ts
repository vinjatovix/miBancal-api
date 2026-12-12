import type { BedEnvironment } from '../../../../../Beds/domain/valueObjects/BedEnvironment.js';

export type OutlookCrop = {
  readonly plantInstanceId: string;
  readonly bedId: string;
  readonly plantId: string;
  readonly plantSlug: string;
  readonly environment?: BedEnvironment;
  readonly anomalies?: readonly string[];
};
