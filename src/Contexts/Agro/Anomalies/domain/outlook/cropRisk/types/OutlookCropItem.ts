import type { OutlookCropWarning } from './OutlookCropWarning.js';

export type OutlookCropItem = {
  readonly plantInstanceId: string;
  readonly bedId: string;
  readonly plantId: string;
  readonly plantSlug: string;
  readonly warnings: readonly OutlookCropWarning[];
};

export type OutlookCropItemPrimitives = {
  plantInstanceId: string;
  bedId: string;
  plantId: string;
  plantSlug: string;
  warnings: OutlookCropWarning[];
};
