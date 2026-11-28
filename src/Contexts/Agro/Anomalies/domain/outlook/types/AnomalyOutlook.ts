import type { CalendarDate } from '../../../../../../shared/domain/value-objects/index.js';
import type { Hemisphere } from '../../../../Locations/domain/entities/types/Hemisphere.js';
import type { EmergenceWindow } from '../../emergence/index.js';
import type { FavourableConditionsEntry } from '../../favourableConditions/index.js';

export type UnavailableAnomalyOutlook = {
  readonly status: 'unavailable';
  readonly reason: 'noSiteCoordinates';
};

export type AvailableAnomalyOutlook = {
  readonly status: 'available';
  readonly asOf: CalendarDate;
  readonly hemisphere: Hemisphere;
  readonly emergenceWindows: readonly EmergenceWindow[];
  readonly favourableConditions: readonly FavourableConditionsEntry[];
};

export type AnomalyOutlook =
  UnavailableAnomalyOutlook | AvailableAnomalyOutlook;
