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
};

export const assessAnomalyOutlook = ({
  hemisphere,
  weather,
  pests,
  sheets
}: AnomalyOutlookInput): AvailableAnomalyOutlook => {
  const days = outlookDays(weather);

  return {
    status: 'available',
    asOf: weather.today,
    hemisphere,
    emergenceWindows: pests.map((pest) =>
      assessEmergenceWindow({ pest, weather, hemisphere })
    ),
    favourableConditions: sheets.map((sheet) =>
      assessFavourableConditions({ sheet, days, weather })
    )
  };
};

export const anomalyOutlookToPrimitives = (
  outlook: AnomalyOutlook
): AnomalyOutlookPrimitives =>
  outlook.status === 'unavailable'
    ? { status: 'unavailable', reason: outlook.reason }
    : {
        status: 'available',
        asOf: outlook.asOf.toString(),
        hemisphere: outlook.hemisphere,
        emergenceWindows: outlook.emergenceWindows.map(
          emergenceWindowToPrimitives
        ),
        favourableConditions: outlook.favourableConditions.map(
          favourableConditionsEntryToPrimitives
        )
      };
