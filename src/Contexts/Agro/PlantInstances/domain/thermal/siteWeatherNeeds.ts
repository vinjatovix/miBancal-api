import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import {
  coordinatesOf,
  mergeSiteWeatherNeeds,
  type SiteWeatherNeed
} from '../../../shared/domain/siteWeather/index.js';
import type { CropResidence } from '../entities/types/index.js';
import { siteIdOfResidence, type CropPlaces } from './CropPlaces.js';
import { earliestCountsFrom, milestoneStartsOf } from './milestoneStart.js';
import { nurseryPeriodOf, type NurseryPeriod } from './nurseryPeriod.js';
import {
  thermalEligibilityOf,
  type ThermalCropContext
} from './thermalEligibility.js';

const laterOf = (a: CalendarDate, b: CalendarDate): CalendarDate =>
  a.isBefore(b) ? b : a;

const needAt = (
  siteId: string | undefined,
  places: CropPlaces,
  pastFrom?: CalendarDate
): SiteWeatherNeed[] => {
  const coordinates =
    siteId === undefined
      ? undefined
      : coordinatesOf(places.sitesById.get(siteId));

  if (siteId === undefined || coordinates === undefined) return [];

  return [{ siteId, coordinates, ...(pastFrom !== undefined && { pastFrom }) }];
};

const endsAfter = (
  next: CropResidence | undefined,
  windowFrom: CalendarDate
): boolean => next === undefined || windowFrom.isBefore(next.from);

const pastNeedsOf = (
  residences: readonly CropResidence[],
  places: CropPlaces,
  windowFrom: CalendarDate
): SiteWeatherNeed[] =>
  residences.flatMap((residence, index) =>
    endsAfter(residences[index + 1], windowFrom)
      ? needAt(
          siteIdOfResidence(residence, places.bedsById),
          places,
          laterOf(residence.from, windowFrom)
        )
      : []
  );

const nurseryNeedsOf = (
  nursery: NurseryPeriod | undefined,
  places: CropPlaces,
  windowFrom: CalendarDate
): SiteWeatherNeed[] =>
  nursery !== undefined && windowFrom.isBefore(nursery.until)
    ? needAt(
        siteIdOfResidence(nursery.residence, places.bedsById),
        places,
        laterOf(nursery.from, windowFrom)
      )
    : [];

export const siteWeatherNeedsOf = (
  context: ThermalCropContext
): SiteWeatherNeed[] => {
  const eligibility = thermalEligibilityOf(context);

  if (!eligibility.eligible) return [];

  const { crop, places } = context;
  const windowFrom = earliestCountsFrom(
    milestoneStartsOf(eligibility.thermal, crop, places.bedsById)
  );
  const past =
    windowFrom === undefined
      ? []
      : [
          ...pastNeedsOf(crop.residences(), places, windowFrom),
          ...nurseryNeedsOf(nurseryPeriodOf(crop), places, windowFrom)
        ];

  return mergeSiteWeatherNeeds([
    ...needAt(eligibility.siteId, places),
    ...past
  ]);
};
