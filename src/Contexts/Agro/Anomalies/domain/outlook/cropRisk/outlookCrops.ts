import type {
  OutlookCrop,
  OutlookCropItem,
  OutlookCropWarning
} from './types/index.js';

export type RiskCrop = {
  readonly item: OutlookCropItem;
  readonly anomalies: readonly string[];
};

const warningsOf = (crop: OutlookCrop): OutlookCropWarning[] =>
  crop.environment === 'greenhouse' ? ['greenhouse'] : [];

const byBedThenCrop = (left: RiskCrop, right: RiskCrop): number =>
  left.item.bedId.localeCompare(right.item.bedId) ||
  left.item.plantInstanceId.localeCompare(right.item.plantInstanceId);

const riskCropOf = (crop: OutlookCrop): RiskCrop => ({
  item: {
    plantInstanceId: crop.plantInstanceId,
    bedId: crop.bedId,
    plantId: crop.plantId,
    plantSlug: crop.plantSlug,
    warnings: warningsOf(crop)
  },
  anomalies: crop.anomalies ?? []
});

export const riskCropsOf = (crops: readonly OutlookCrop[]): RiskCrop[] =>
  crops
    .filter((crop) => crop.environment !== 'indoor')
    .map(riskCropOf)
    .sort(byBedThenCrop);

export const affectedCropsOf = (
  slug: string,
  riskCrops: readonly RiskCrop[]
): OutlookCropItem[] =>
  riskCrops
    .filter(({ anomalies }) => anomalies.includes(slug))
    .map(({ item }) => item);

export const cropsWithoutAnomalyList = (
  riskCrops: readonly RiskCrop[]
): OutlookCropItem[] =>
  riskCrops
    .filter(({ anomalies }) => anomalies.length === 0)
    .map(({ item }) => item);
