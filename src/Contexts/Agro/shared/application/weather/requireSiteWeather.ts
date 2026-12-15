import { createError } from '../../../../../shared/errors/index.js';
import type { SiteWeather } from '../../domain/siteWeather/index.js';

export const requireSiteWeather = (
  weatherBySite: ReadonlyMap<string, SiteWeather>,
  siteId: string
): SiteWeather => {
  const weather = weatherBySite.get(siteId);

  if (weather === undefined) {
    throw createError.internal(`No weather was read for site ${siteId}`);
  }

  return weather;
};
