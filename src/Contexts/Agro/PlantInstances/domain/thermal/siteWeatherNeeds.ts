import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';
import type { CropResidence } from '../entities/types/index.js';
import {
  coordinatesOf,
  siteIdOfResidence,
  type CropPlaces,
  type SiteCoordinates
} from './CropPlaces.js';
import { earliestCountsFrom, milestoneStartsOf } from './milestoneStart.js';
import { nurseryPeriodOf, type NurseryPeriod } from './nurseryPeriod.js';
import {
  thermalEligibilityOf,
  type ThermalCropContext
} from './thermalEligibility.js';

export type SiteWeatherNeed = {
  readonly siteId: string;
  readonly coordinates: SiteCoordinates;
  readonly pastFrom?: CalendarDate;
};

const laterOf = (a: CalendarDate, b: CalendarDate): CalendarDate =>
  a.isBefore(b) ? b : a;

const earlierOf = (
  a: CalendarDate | undefined,
  b: CalendarDate | undefined
): CalendarDate | undefined => {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return a.isBefore(b) ? a : b;
};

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

export const mergeSiteWeatherNeeds = (
  needs: readonly SiteWeatherNeed[]
): SiteWeatherNeed[] => {
  const bySite = new Map<string, SiteWeatherNeed>();

  for (const need of needs) {
    const pastFrom = earlierOf(
      bySite.get(need.siteId)?.pastFrom,
      need.pastFrom
    );
    bySite.set(need.siteId, {
      siteId: need.siteId,
      coordinates: need.coordinates,
      ...(pastFrom !== undefined && { pastFrom })
    });
  }

  return [...bySite.values()];
};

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
