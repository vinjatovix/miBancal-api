import type {
  SiteWeather,
  SiteWeatherNeed
} from '../../domain/siteWeather/index.js';

export type SiteWeatherRequest = SiteWeatherNeed;

export interface SiteWeatherReader {
  /** One entry per distinct `siteId`, keyed by it. */
  read(
    requests: readonly SiteWeatherRequest[]
  ): Promise<ReadonlyMap<string, SiteWeather>>;
}
