import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../../Locations/domain/entities/types/Hemisphere.js';
import type { EmergenceWindow } from '../../emergence/index.js';
import type { WeatherRiskEntry } from '../../weatherRisk/index.js';
import type { CropRisk, OutlookCropItem } from '../cropRisk/types/index.js';

export type OutlookEmergenceEntry = EmergenceWindow & CropRisk;

export type OutlookWeatherRiskEntry = WeatherRiskEntry & CropRisk;

export type UnavailableAnomalyOutlook = {
  readonly status: 'unavailable';
  readonly reason: 'noSiteCoordinates';
};

export type AvailableAnomalyOutlook = {
  readonly status: 'available';
  readonly asOf: CalendarDate;
  readonly hemisphere: Hemisphere;
  readonly emergenceWindows: readonly OutlookEmergenceEntry[];
  readonly weatherRisks: readonly OutlookWeatherRiskEntry[];
  readonly cropsWithoutAnomalyList: readonly OutlookCropItem[];
};

export type AnomalyOutlook =
  UnavailableAnomalyOutlook | AvailableAnomalyOutlook;
