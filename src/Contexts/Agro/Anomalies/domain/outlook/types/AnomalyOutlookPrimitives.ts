import type { Hemisphere } from '../../../../Locations/domain/entities/types/Hemisphere.js';
import type { EmergenceWindowPrimitives } from '../../emergence/index.js';
import type { WeatherRiskEntryPrimitives } from '../../weatherRisk/index.js';
import type {
  CropRiskPrimitives,
  OutlookCropItemPrimitives
} from '../cropRisk/types/index.js';
import type { UnavailableAnomalyOutlook } from './AnomalyOutlook.js';

export type OutlookEmergenceEntryPrimitives = EmergenceWindowPrimitives &
  CropRiskPrimitives;

export type OutlookWeatherRiskEntryPrimitives = WeatherRiskEntryPrimitives &
  CropRiskPrimitives;

export type AnomalyOutlookPrimitives =
  | UnavailableAnomalyOutlook
  | {
      status: 'available';
      asOf: string;
      hemisphere: Hemisphere;
      emergenceWindows: OutlookEmergenceEntryPrimitives[];
      weatherRisks: OutlookWeatherRiskEntryPrimitives[];
      cropsWithoutAnomalyList: OutlookCropItemPrimitives[];
    };
