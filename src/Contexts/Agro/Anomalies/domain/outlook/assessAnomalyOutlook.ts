import type { Hemisphere } from '../../../Locations/domain/entities/types/Hemisphere.js';
import type { SiteWeather } from '../../../shared/domain/siteWeather/index.js';
import {
  assessEmergenceWindow,
  emergenceWindowToPrimitives,
  type PestEmergenceView
} from '../emergence/index.js';
import {
  assessFavourableConditions,
  favourableConditionsEntryToPrimitives,
  outlookDays,
  type FavourableConditionsView
} from '../favourableConditions/index.js';
import { emergenceAttention, favourableAttention } from './attention/index.js';
import {
  affectedCropsOf,
  cropsWithoutAnomalyList,
  type CropRisk,
  type CropRiskPrimitives,
  type OutlookCrop,
  type OutlookCropItem,
  type OutlookCropItemPrimitives,
  outlookRemediesOf,
  riskCropsOf
} from './cropRisk/index.js';
import type {
  AnomalyOutlook,
  AnomalyOutlookPrimitives,
  AvailableAnomalyOutlook
} from './types/index.js';

export type AnomalyOutlookInput = {
  readonly hemisphere: Hemisphere;
  readonly weather: SiteWeather;
  readonly pests: readonly PestEmergenceView[];
  readonly sheets: readonly FavourableConditionsView[];
  readonly crops: readonly OutlookCrop[];
  readonly remedyNames: ReadonlyMap<string, string>;
};

export const assessAnomalyOutlook = ({
  hemisphere,
  weather,
  pests,
  sheets,
  crops,
  remedyNames
}: AnomalyOutlookInput): AvailableAnomalyOutlook => {
  const days = outlookDays(weather);
  const riskCrops = riskCropsOf(crops);

  return {
    status: 'available',
    asOf: weather.today,
    hemisphere,
    emergenceWindows: pests.map((pest) => {
      const window = assessEmergenceWindow({ pest, weather, hemisphere });

      return {
        ...window,
        affectedCrops: affectedCropsOf(pest.slug, riskCrops),
        remedies: outlookRemediesOf(pest.remedies, remedyNames),
        attention: emergenceAttention(window, weather.today)
      };
    }),
    favourableConditions: sheets.map((sheet) => {
      const entry = assessFavourableConditions({ sheet, days, weather });

      return {
        ...entry,
        affectedCrops: affectedCropsOf(sheet.slug, riskCrops),
        remedies: outlookRemediesOf(sheet.remedies, remedyNames),
        attention: favourableAttention(entry.stretches)
      };
    }),
    cropsWithoutAnomalyList: cropsWithoutAnomalyList(riskCrops)
  };
};

const cropItemToPrimitives = (
  item: OutlookCropItem
): OutlookCropItemPrimitives => ({
  plantInstanceId: item.plantInstanceId,
  bedId: item.bedId,
  plantId: item.plantId,
  plantSlug: item.plantSlug,
  warnings: [...item.warnings]
});

const cropRiskToPrimitives = (risk: CropRisk): CropRiskPrimitives => ({
  affectedCrops: risk.affectedCrops.map(cropItemToPrimitives),
  remedies: risk.remedies.map(({ slug, name, purposes }) => ({
    slug,
    name,
    purposes: [...purposes]
  })),
  attention: risk.attention
});

export const anomalyOutlookToPrimitives = (
  outlook: AnomalyOutlook
): AnomalyOutlookPrimitives =>
  outlook.status === 'unavailable'
    ? { status: 'unavailable', reason: outlook.reason }
    : {
        status: 'available',
        asOf: outlook.asOf.toString(),
        hemisphere: outlook.hemisphere,
        emergenceWindows: outlook.emergenceWindows.map((entry) => ({
          ...emergenceWindowToPrimitives(entry),
          ...cropRiskToPrimitives(entry)
        })),
        favourableConditions: outlook.favourableConditions.map((entry) => ({
          ...favourableConditionsEntryToPrimitives(entry),
          ...cropRiskToPrimitives(entry)
        })),
        cropsWithoutAnomalyList:
          outlook.cropsWithoutAnomalyList.map(cropItemToPrimitives)
      };
