import type { Hemisphere } from '../../../../Locations/domain/entities/types/Hemisphere.js';
import type { EmergenceWindowPrimitives } from '../../emergence/index.js';
import type { FavourableConditionsEntryPrimitives } from '../../favourableConditions/index.js';
import type {
  CropRiskPrimitives,
  OutlookCropItemPrimitives
} from '../cropRisk/types/index.js';
import type { UnavailableAnomalyOutlook } from './AnomalyOutlook.js';

export type OutlookEmergenceEntryPrimitives = EmergenceWindowPrimitives &
  CropRiskPrimitives;

export type OutlookFavourableEntryPrimitives =
  FavourableConditionsEntryPrimitives & CropRiskPrimitives;

export type AnomalyOutlookPrimitives =
  | UnavailableAnomalyOutlook
  | {
      status: 'available';
      asOf: string;
      hemisphere: Hemisphere;
      emergenceWindows: OutlookEmergenceEntryPrimitives[];
      favourableConditions: OutlookFavourableEntryPrimitives[];
      cropsWithoutAnomalyList: OutlookCropItemPrimitives[];
    };
