import type { Attention } from '../../attention/Attention.js';
import type {
  OutlookCropItem,
  OutlookCropItemPrimitives
} from './OutlookCropItem.js';
import type {
  OutlookRemedyItem,
  OutlookRemedyItemPrimitives
} from './OutlookRemedyItem.js';

export type CropRisk = {
  readonly affectedCrops: readonly OutlookCropItem[];
  readonly remedies: readonly OutlookRemedyItem[];
  readonly attention: Attention;
};

export type CropRiskPrimitives = {
  affectedCrops: OutlookCropItemPrimitives[];
  remedies: OutlookRemedyItemPrimitives[];
  attention: Attention;
};
