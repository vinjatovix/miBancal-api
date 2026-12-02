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

export type SiteWeatherCellGroup = {
  readonly cell: string;
  readonly coordinates: SiteCoordinates;
  readonly pastFrom?: CalendarDate;
  readonly siteIds: readonly string[];
};

const joinCellGroup = (
  group: SiteWeatherCellGroup,
  need: SiteWeatherNeed
): SiteWeatherCellGroup => {
  const pastFrom = earlierOf(group.pastFrom, need.pastFrom);

  return {
    cell: group.cell,
    coordinates: group.coordinates,
    ...(pastFrom !== undefined && { pastFrom }),
    siteIds: [...group.siteIds, need.siteId]
  };
};

export const groupSiteWeatherNeedsByCell = (
  needs: readonly SiteWeatherNeed[],
  cellOf: (coordinates: SiteCoordinates) => string
): SiteWeatherCellGroup[] => {
  const byCell = new Map<string, SiteWeatherCellGroup>();

  for (const need of mergeSiteWeatherNeeds(needs)) {
    const cell = cellOf(need.coordinates);
    const group = byCell.get(cell);

    byCell.set(
      cell,
      group === undefined
        ? {
            cell,
            coordinates: need.coordinates,
            ...(need.pastFrom !== undefined && { pastFrom: need.pastFrom }),
            siteIds: [need.siteId]
          }
        : joinCellGroup(group, need)
    );
  }

  return [...byCell.values()];
};
