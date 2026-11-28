import type { CalendarDate } from '../../../../../shared/domain/value-objects/index.js';

export type SiteCoordinates = {
  readonly latitude: number;
  readonly longitude: number;
};

export type SiteWeatherNeed = {
  readonly siteId: string;
  readonly coordinates: SiteCoordinates;
  readonly pastFrom?: CalendarDate;
};

export const coordinatesOf = (
  site:
    | {
        readonly latitude?: number | undefined;
        readonly longitude?: number | undefined;
      }
    | undefined
): SiteCoordinates | undefined =>
  site?.latitude === undefined || site.longitude === undefined
    ? undefined
    : { latitude: site.latitude, longitude: site.longitude };

export const earlierOf = (
  a: CalendarDate | undefined,
  b: CalendarDate | undefined
): CalendarDate | undefined => {
  if (a === undefined) return b;
  if (b === undefined) return a;
  return a.isBefore(b) ? a : b;
};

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
