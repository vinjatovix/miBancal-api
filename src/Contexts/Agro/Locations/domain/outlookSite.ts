import {
  coordinatesOf,
  type SiteCoordinates
} from '../../shared/domain/siteWeather/index.js';
import type { Location } from './entities/Location.js';
import type { Hemisphere } from './entities/types/Hemisphere.js';

export type OutlookSite = {
  readonly coordinates: SiteCoordinates;
  readonly hemisphere: Hemisphere;
};

export const outlookSiteOf = (location: Location): OutlookSite | undefined => {
  const coordinates = coordinatesOf(location);
  const { hemisphere } = location;

  return coordinates === undefined || hemisphere === undefined
    ? undefined
    : { coordinates, hemisphere };
};
